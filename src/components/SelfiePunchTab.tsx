import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  MapPin,
  MessageCircle,
  RefreshCw,
  Share2,
  ShieldCheck,
} from 'lucide-react';
import {
  AttendanceRecord,
  ROLE_LABELS,
  SchoolSettings,
  UserProfile,
} from '../types';
import {
  calculateLiveWorkingMinutes,
  calculateMissedEntryMetrics,
  calculatePunchInMetrics,
  formatDuration,
  formatTime12h,
  getCurrentHHMM,
  getEffectiveSchedule,
  getLateCutoffHHMM,
  getTodayDateStr,
} from '../utils/dateAndTime';
import {
  buildGoogleMapsUrl,
  buildWhatsAppShareUrl,
  canShareFiles,
  copyImageDataUrlToClipboard,
  createStampedSelfieCard,
  extractCoordsFromLocation,
  formatAttendanceWhatsAppMessage,
  GpsCoords,
} from '../utils/whatsapp';

function getSelfieKey(uid: string, dateStr: string, eventType: 'in' | 'out'): string {
  return `nes_selfie_${uid}_${dateStr}_${eventType}`;
}

function readSavedSelfie(uid: string, dateStr: string, eventType: 'in' | 'out'): string | null {
  try {
    const specific = localStorage.getItem(getSelfieKey(uid, dateStr, eventType));
    if (specific) return specific;
    if (eventType === 'in') {
      return localStorage.getItem(`nes_selfie_${uid}_${dateStr}`);
    }
    return null;
  } catch {
    return null;
  }
}

function saveSelfieToStorage(uid: string, dateStr: string, eventType: 'in' | 'out', dataUrl: string) {
  try {
    localStorage.setItem(getSelfieKey(uid, dateStr, eventType), dataUrl);
    if (eventType === 'in') {
      localStorage.setItem(`nes_selfie_${uid}_${dateStr}`, dataUrl);
    }
  } catch {
    // ignore storage quota errors; in-memory state still works for sharing
  }
}

interface SelfiePunchTabProps {
  profile: UserProfile;
  settings: SchoolSettings;
  todayRecord: AttendanceRecord | null;
  onPunchIn: (locationText: string, notes: string) => Promise<AttendanceRecord>;
  onPunchOut: (record: AttendanceRecord, notes: string) => Promise<AttendanceRecord>;
}

export const SelfiePunchTab: React.FC<SelfiePunchTabProps> = ({
  profile,
  settings,
  todayRecord,
  onPunchIn,
  onPunchOut,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [cameraLoading, setCameraLoading] = useState(false);
  const [cameraPermissionState, setCameraPermissionState] = useState<
    'prompt' | 'granted' | 'denied' | 'unknown'
  >('unknown');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const todayKeyDate = getTodayDateStr();
  const [inSelfieImage, setInSelfieImage] = useState<string | null>(() =>
    readSavedSelfie(profile.uid, todayKeyDate, 'in'),
  );
  const [outSelfieImage, setOutSelfieImage] = useState<string | null>(() =>
    readSavedSelfie(profile.uid, todayKeyDate, 'out'),
  );
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [selectedShareEvent, setSelectedShareEvent] = useState<'in' | 'out' | null>(null);
  const [locationText, setLocationText] = useState('Navira Campus, Gariya Balua');
  const [gpsCoords, setGpsCoords] = useState<GpsCoords | null>(null);
  const [locating, setLocating] = useState(false);
  const [locationPermissionNote, setLocationPermissionNote] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [nowDisplay, setNowDisplay] = useState(() => getCurrentHHMM());
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [lastPunchResult, setLastPunchResult] = useState<{
    record: AttendanceRecord;
    eventType: 'in' | 'out';
  } | null>(null);
  const [copiedWhatsApp, setCopiedWhatsApp] = useState(false);
  const [stampedCard, setStampedCard] = useState<{
    file: File;
    dataUrl: string;
    recordId: string;
    eventType: 'in' | 'out';
    coordsKey: string;
  } | null>(null);
  const [shareStatusNote, setShareStatusNote] = useState<string | null>(null);
  const [sharingPhoto, setSharingPhoto] = useState(false);

  const hasPunchedIn = !!(
    todayRecord &&
    todayRecord.inTime &&
    todayRecord.status !== 'absent' &&
    todayRecord.status !== 'leave'
  );
  const isOnApprovedLeaveToday = todayRecord?.status === 'leave';
  const isCompletedToday =
    (hasPunchedIn && !!(todayRecord && todayRecord.outTime)) || isOnApprovedLeaveToday;

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraStream(null);
  }, []);

  const startCamera = useCallback(async () => {
    setCameraError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError(
        'Camera API is unavailable in this browser. Open in HTTPS or allow camera access in browser settings.',
      );
      return;
    }

    // Stop any previous active stream cleanly before opening a fresh one
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }

    setCameraLoading(true);
    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'user' }, width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false,
        });
      } catch {
        // Fallback for devices without facingMode: 'user' constraint support
        stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false,
        });
      }
      streamRef.current = stream;
      setCameraStream(stream);
      setCameraPermissionState('granted');
    } catch (err) {
      const errName = err instanceof DOMException ? err.name : '';
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        setCameraPermissionState('denied');
        setCameraError(
          'Camera permission is blocked. Tap the lock/camera icon in your browser address bar, allow Camera permission, then tap Grant Camera Permission.',
        );
      } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
        setCameraError('No camera device found on this device.');
      } else if (errName === 'NotReadableError' || errName === 'TrackStartError') {
        setCameraError('Camera is busy in another app. Close other camera apps and retry.');
      } else {
        setCameraError('Unable to start live camera. Please grant camera permission and retry.');
      }
    } finally {
      setCameraLoading(false);
    }
  }, []);

  // Attach active MediaStream to <video> whenever cameraStream updates
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !cameraStream) return;
    video.srcObject = cameraStream;
    const playPromise = video.play();
    if (playPromise !== undefined) {
      playPromise.catch(() => {
        // Auto-play handled via muted + playsInline attributes
      });
    }
  }, [cameraStream]);

  // Check camera permission state & auto-start live camera immediately (no "Open Camera" click needed)
  useEffect(() => {
    let active = true;
    const initPermissionsAndCamera = async () => {
      if (navigator.permissions && navigator.permissions.query) {
        try {
          const status = await navigator.permissions.query({ name: 'camera' as PermissionName });
          if (active) {
            setCameraPermissionState(status.state);
          }
          status.onchange = () => {
            if (active) {
              setCameraPermissionState(status.state);
              if (status.state === 'granted' && !streamRef.current && !isCompletedToday) {
                void startCamera();
              }
            }
          };
        } catch {
          // Some browsers do not support permissions.query('camera')
        }
      }

      if (!isCompletedToday) {
        void startCamera();
        if (navigator.geolocation) {
          navigator.geolocation.getCurrentPosition(
            (pos) => {
              const lat = Number(pos.coords.latitude.toFixed(6));
              const lng = Number(pos.coords.longitude.toFixed(6));
              if (active) {
                setGpsCoords({ lat, lng });
                setLocationText(`Navira Campus (${lat.toFixed(6)}, ${lng.toFixed(6)})`);
              }
            },
            () => {
              // Keep default campus text if user declines location
            },
            { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
          );
        }
      }
    };

    void initPermissionsAndCamera();

    return () => {
      active = false;
      stopCamera();
    };
  }, [isCompletedToday, startCamera, stopCamera]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowDisplay(getCurrentHHMM());
    }, 15000);
    return () => window.clearInterval(timer);
  }, []);

  const capturePhotoFromLiveFeed = (): string | null => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !cameraStream || video.readyState < 2) return null;
    canvas.width = 640;
    canvas.height = 640;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const vw = video.videoWidth || 640;
    const vh = video.videoHeight || 640;
    const size = Math.min(vw, vh);
    const sx = (vw - size) / 2;
    const sy = (vh - size) / 2;
    ctx.drawImage(video, sx, sy, size, size, 0, 0, 640, 640);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
    setCapturedImage(dataUrl);
    const activeEventType: 'in' | 'out' = hasPunchedIn ? 'out' : 'in';
    if (activeEventType === 'in') {
      setInSelfieImage(dataUrl);
    } else {
      setOutSelfieImage(dataUrl);
    }
    saveSelfieToStorage(profile.uid, getTodayDateStr(), activeEventType, dataUrl);
    stopCamera();
    return dataUrl;
  };

  const handleRetakeSelfie = async () => {
    setCapturedImage(null);
    await startCamera();
  };

  const detectLocation = () => {
    setLocationPermissionNote(null);
    if (!navigator.geolocation) {
      setLocationPermissionNote('GPS location is not supported in this browser.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setGpsCoords({ lat, lng });
        setLocationText(`Navira Campus (${lat.toFixed(6)}, ${lng.toFixed(6)})`);
        setLocating(false);
      },
      (err) => {
        setGpsCoords(null);
        setLocationText('Navira Campus, Gariya Balua');
        if (err.code === err.PERMISSION_DENIED) {
          setLocationPermissionNote(
            'Location permission denied — allow Location in browser settings to attach GPS coordinates.',
          );
        }
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const effectiveSchedule = getEffectiveSchedule(settings, profile);

  // Build stamped selfie card automatically for the active IN or OUT photo
  useEffect(() => {
    const targetRecord = lastPunchResult?.record || (todayRecord?.inTime ? todayRecord : null);
    if (!targetRecord || targetRecord.status === 'absent' || targetRecord.status === 'leave') return;
    const defaultEvent: 'in' | 'out' = lastPunchResult?.eventType || (targetRecord.outTime ? 'out' : 'in');
    const targetEvent: 'in' | 'out' =
      selectedShareEvent === 'out' && targetRecord.outTime
        ? 'out'
        : selectedShareEvent === 'in'
          ? 'in'
          : defaultEvent;
    const sourcePhoto =
      targetEvent === 'out'
        ? outSelfieImage || inSelfieImage || capturedImage
        : inSelfieImage || capturedImage;
    if (!sourcePhoto) return;

    const coords = gpsCoords || extractCoordsFromLocation(targetRecord.locationText);
    const coordsKey = coords ? `${coords.lat.toFixed(6)},${coords.lng.toFixed(6)}` : '';
    if (
      stampedCard &&
      stampedCard.recordId === targetRecord.id &&
      stampedCard.eventType === targetEvent &&
      stampedCard.coordsKey === coordsKey
    ) {
      return;
    }

    let active = true;
    createStampedSelfieCard({
      selfieDataUrl: sourcePhoto,
      schoolName: settings.schoolName,
      profile,
      record: targetRecord,
      eventType: targetEvent,
      coords,
    })
      .then(({ file, dataUrl }) => {
        if (active) {
          setStampedCard({
            file,
            dataUrl,
            recordId: targetRecord.id,
            eventType: targetEvent,
            coordsKey,
          });
        }
      })
      .catch(() => {
        // non-fatal; text + GPS WhatsApp share remains available
      });

    return () => {
      active = false;
    };
  }, [
    capturedImage,
    inSelfieImage,
    outSelfieImage,
    selectedShareEvent,
    lastPunchResult,
    todayRecord,
    gpsCoords,
    settings.schoolName,
    profile,
    stampedCard,
  ]);

  const handlePunchSubmit = async () => {
    setFeedback(null);
    setCameraError(null);
    setShareStatusNote(null);

    // Always snap the live camera frame if the live feed is active
    let activeSelfieUrl = capturedImage;
    if (cameraStream) {
      const snapped = capturePhotoFromLiveFeed();
      if (snapped) {
        activeSelfieUrl = snapped;
      } else if (!activeSelfieUrl) {
        setCameraError('Live camera frame is still warming up. Wait 1 second and tap again.');
        return;
      }
    } else if (!activeSelfieUrl) {
      setCameraError('Please allow Camera permission so your live selfie can be verified.');
      await startCamera();
      return;
    }

    setSubmitting(true);
    try {
      const punchTime = getCurrentHHMM();
      let savedRecord: AttendanceRecord | null = null;
      let eventType: 'in' | 'out' = 'in';

      if (!hasPunchedIn) {
        const created = await onPunchIn(locationText, notes);
        const check = calculatePunchInMetrics(created.inTime || punchTime, effectiveSchedule);
        const finalLate = created.status === 'late' || check.status === 'late';
        const lateMins = created.lateByMinutes || check.lateByMinutes;
        savedRecord = created;
        eventType = 'in';
        setInSelfieImage(activeSelfieUrl);
        saveSelfieToStorage(profile.uid, getTodayDateStr(), 'in', activeSelfieUrl);
        setCapturedImage(null);
        setSelectedShareEvent('in');
        setLastPunchResult({ record: created, eventType: 'in' });
        setCopiedWhatsApp(false);
        setFeedback(
          finalLate
            ? `Clock-In recorded at ${formatTime12h(created.inTime || punchTime)} — Marked LATE (+${lateMins}m past ${formatTime12h(effectiveSchedule.shiftStartTime)}).`
            : `Clock-In recorded On Time at ${formatTime12h(created.inTime || punchTime)}.`,
        );
        setNotes('');
      } else if (todayRecord && !todayRecord.outTime) {
        const updated = await onPunchOut(todayRecord, notes);
        savedRecord = updated;
        eventType = 'out';
        setOutSelfieImage(activeSelfieUrl);
        saveSelfieToStorage(profile.uid, getTodayDateStr(), 'out', activeSelfieUrl);
        setCapturedImage(null);
        setSelectedShareEvent('out');
        setLastPunchResult({ record: updated, eventType: 'out' });
        setCopiedWhatsApp(false);
        setFeedback(
          `Clock-Out recorded at ${formatTime12h(updated.outTime || punchTime)}. Total Working Hours: ${formatDuration(updated.durationMinutes)}.`,
        );
        setNotes('');
      }

      // Immediately prepare stamped selfie photo card + try sharing photo & details to WhatsApp
      if (savedRecord && activeSelfieUrl) {
        const resolvedCoords = gpsCoords || extractCoordsFromLocation(savedRecord.locationText);
        const waMsg = formatAttendanceWhatsAppMessage({
          schoolName: settings.schoolName,
          profile,
          record: savedRecord,
          eventType,
          coords: resolvedCoords,
          settings,
        });
        try {
          const card = await createStampedSelfieCard({
            selfieDataUrl: activeSelfieUrl,
            schoolName: settings.schoolName,
            profile,
            record: savedRecord,
            eventType,
            coords: resolvedCoords,
          });
          const resolvedCoordsKey = resolvedCoords
            ? `${resolvedCoords.lat.toFixed(6)},${resolvedCoords.lng.toFixed(6)}`
            : '';
          setStampedCard({
            file: card.file,
            dataUrl: card.dataUrl,
            recordId: savedRecord.id,
            eventType,
            coordsKey: resolvedCoordsKey,
          });

          if (canShareFiles(card.file)) {
            try {
              await navigator.share({
                files: [card.file],
                title: `${settings.schoolName} Attendance`,
                text: waMsg,
              });
              setShareStatusNote('Photo & attendance details sent to your share menu.');
            } catch (shareErr) {
              const errName = shareErr instanceof DOMException ? shareErr.name : '';
              if (errName !== 'AbortError') {
                setShareStatusNote(
                  'Your photo card is ready below — tap "Share Photo + Data to WhatsApp" to send it to your school group.',
                );
              }
            }
          } else {
            setShareStatusNote(
              'Attendance saved! Tap "Share Photo + Data" on mobile or download the stamped photo and share it to your school WhatsApp group.',
            );
          }
        } catch {
          setShareStatusNote(
            'Attendance saved! Use the WhatsApp button below to share your details and GPS link.',
          );
        }
      }
    } catch (err) {
      let friendly = 'Unable to save attendance punch. Please try again.';
      if (err instanceof Error && err.message) {
        try {
          const parsed = JSON.parse(err.message) as { error?: string };
          if (parsed.error && parsed.error.toLowerCase().includes('permission')) {
            friendly = 'Permission denied while saving attendance. Please ask the School Owner to verify your account is active and try again.';
          } else if (parsed.error) {
            friendly = parsed.error;
          } else {
            friendly = err.message;
          }
        } catch {
          friendly = err.message;
        }
      }
      setCameraError(friendly);
    } finally {
      setSubmitting(false);
    }
  };

  const liveMissedCheck = calculateMissedEntryMetrics(effectiveSchedule, nowDisplay);
  const liveWorkingMinutes =
    hasPunchedIn && todayRecord && !todayRecord.outTime
      ? calculateLiveWorkingMinutes(todayRecord.inTime, nowDisplay)
      : todayRecord?.durationMinutes || 0;
  const showLiveFeed = !!cameraStream && !isCompletedToday;
  const completedDisplayPhoto =
    isCompletedToday ? outSelfieImage || inSelfieImage || capturedImage : capturedImage;
  const isShowingCaptured = !!completedDisplayPhoto && !cameraStream;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Live Camera Frame (Auto-Opens — No Manual "Open Camera" or "Upload Photo") */}
      <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
        <div className="flex items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Live Camera Selfie Verification
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {profile.fullName} · {profile.empId} · {ROLE_LABELS[profile.role]}
            </p>
          </div>
          <span className="font-mono-nums text-sm font-semibold text-teal-700 dark:text-teal-400">
            {formatTime12h(nowDisplay)}
          </span>
        </div>

        <div className="aspect-square max-w-sm mx-auto rounded-2xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 overflow-hidden flex items-center justify-center relative">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            onLoadedMetadata={() => {
              videoRef.current?.play().catch(() => {});
            }}
            className={`w-full h-full object-cover scale-x-[-1] ${
              showLiveFeed && !isShowingCaptured ? 'block' : 'hidden'
            }`}
          />

          {isShowingCaptured && completedDisplayPhoto && (
            <img
              src={completedDisplayPhoto}
              alt="Captured attendance selfie"
              className="w-full h-full object-cover"
            />
          )}

          {!cameraStream && !isShowingCaptured && (
            <div className="p-6 text-center space-y-2.5">
              <div className="mx-auto w-14 h-14 rounded-2xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center">
                {cameraLoading ? (
                  <RefreshCw className="w-7 h-7 animate-spin" />
                ) : (
                  <Camera className="w-7 h-7" />
                )}
              </div>
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                {cameraLoading
                  ? 'Starting Live Camera...'
                  : cameraPermissionState === 'denied'
                    ? 'Camera Permission Required'
                    : 'Waiting for Camera Access'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Allow Camera access in your browser prompt to take your live attendance selfie.
              </p>
            </div>
          )}
          <canvas ref={canvasRef} className="hidden" />
        </div>

        {cameraError && (
          <div className="mt-3 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2 overflow-hidden">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span className="min-w-0 flex-1 break-words">{cameraError}</span>
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
          {cameraStream && !isShowingCaptured ? (
            <button
              type="button"
              onClick={capturePhotoFromLiveFeed}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Camera className="w-4 h-4" />
              <span>Capture Live Selfie</span>
            </button>
          ) : isShowingCaptured && !isCompletedToday ? (
            <button
              type="button"
              onClick={handleRetakeSelfie}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-sm font-semibold inline-flex items-center gap-2 hover:opacity-90 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Retake Live Selfie</span>
            </button>
          ) : !cameraStream && !isCompletedToday ? (
            <button
              type="button"
              onClick={() => void startCamera()}
              disabled={cameraLoading}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{cameraLoading ? 'Requesting Permission...' : 'Allow Camera Permission'}</span>
            </button>
          ) : null}
        </div>
      </div>

      {/* Punch Controls & Shift Status */}
      <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            Daily Attendance Punch
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Fixed Entry: <strong>{formatTime12h(effectiveSchedule.shiftStartTime)}</strong> · Fixed
            Exit: <strong>{formatTime12h(effectiveSchedule.shiftEndTime)}</strong> ·{' '}
            {effectiveSchedule.graceMinutes === 0 ? (
              <span>
                Strict fixed time — <strong>LATE</strong> immediately after{' '}
                {formatTime12h(effectiveSchedule.shiftStartTime)}
              </span>
            ) : (
              <span>
                Late after <strong>{formatTime12h(getLateCutoffHHMM(effectiveSchedule))}</strong>
              </span>
            )}
          </p>
        </div>

        {/* Live Late Alert if not punched in past Entry cutoff */}
        {!hasPunchedIn && !isOnApprovedLeaveToday && liveMissedCheck.isPastEntryCutoff && (
          <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs font-medium text-amber-800 dark:text-amber-300 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Past Fixed Entry Time ({formatTime12h(effectiveSchedule.shiftStartTime)}). Not entered
              yet — clocking in now will record as{' '}
              <strong>LATE (+{liveMissedCheck.lateByMinutes}m)</strong>.
            </span>
          </div>
        )}

        {/* Today Status Summary */}
        <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 grid grid-cols-3 gap-3">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Entry (IN)</p>
            <p className="mt-1 text-sm font-semibold font-mono-nums text-teal-700 dark:text-teal-400">
              {hasPunchedIn && todayRecord?.inTime ? formatTime12h(todayRecord.inTime) : '--:--'}
            </p>
            {hasPunchedIn && todayRecord && (todayRecord.lateByMinutes > 0 || todayRecord.status === 'late') && (
              <p className="mt-0.5 text-[11px] font-bold text-amber-600 dark:text-amber-400">
                LATE (+{todayRecord.lateByMinutes}m)
              </p>
            )}
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Exit (OUT)</p>
            <p className="mt-1 text-sm font-semibold font-mono-nums text-slate-900 dark:text-slate-100">
              {todayRecord?.outTime
                ? formatTime12h(todayRecord.outTime)
                : hasPunchedIn
                  ? 'On Campus'
                  : '--:--'}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Working Hours</p>
            <p className="mt-1 text-sm font-semibold font-mono-nums text-slate-900 dark:text-slate-100">
              {hasPunchedIn ? formatDuration(liveWorkingMinutes) : '0h 00m'}
            </p>
            {hasPunchedIn && !todayRecord?.outTime && (
              <p className="mt-0.5 text-[11px] font-medium text-teal-700 dark:text-teal-400">
                Running live
              </p>
            )}
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Campus / Route Location
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              maxLength={140}
              value={locationText}
              onChange={(e) => setLocationText(e.target.value)}
              className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
            <button
              type="button"
              onClick={detectLocation}
              disabled={locating}
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              {locating ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <MapPin className="w-3.5 h-3.5" />
              )}
              <span>GPS</span>
            </button>
          </div>
          {locationPermissionNote && (
            <p className="mt-1 text-[11px] text-amber-700 dark:text-amber-400">
              {locationPermissionNote}
            </p>
          )}
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Shift Note (Optional)
          </label>
          <input
            type="text"
            maxLength={240}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={
              profile.role === 'driver'
                ? 'e.g. Morning pickup trip completed'
                : 'e.g. Morning assembly duty'
            }
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
          />
        </div>

        {feedback && (
          <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs font-medium text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{feedback}</span>
          </div>
        )}

        {isOnApprovedLeaveToday ? (
          <div className="p-4 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 flex items-center gap-3 text-sm text-indigo-900 dark:text-indigo-200">
            <CheckCircle2 className="w-5 h-5 shrink-0 text-indigo-700 dark:text-indigo-400" />
            <div>
              <p className="font-semibold">Approved Leave Today</p>
              <p className="text-xs opacity-85 mt-0.5">
                {todayRecord?.notes || 'Your attendance is recorded as Approved Leave today.'}
              </p>
            </div>
          </div>
        ) : isCompletedToday && todayRecord ? (
          <div className="p-4 rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 flex items-center gap-3 text-sm text-teal-900 dark:text-teal-200">
            <CheckCircle2 className="w-5 h-5 shrink-0 text-teal-700 dark:text-teal-400" />
            <div>
              <p className="font-semibold">
                Today&apos;s Shift Completed · Working Hours:{' '}
                <span className="font-mono-nums">
                  {formatDuration(todayRecord.durationMinutes)}
                </span>
              </p>
              <p className="text-xs opacity-85 mt-0.5">
                Entered at {formatTime12h(todayRecord.inTime)}
                {todayRecord.lateByMinutes > 0 ? ` (LATE +${todayRecord.lateByMinutes}m)` : ' (On Time)'}{' '}
                and exited at {formatTime12h(todayRecord.outTime)}.
              </p>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={handlePunchSubmit}
            disabled={submitting}
            className="w-full min-h-[48px] py-3 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Clock className="w-4 h-4" />
            <span>
              {submitting
                ? 'Saving Punch...'
                : !hasPunchedIn
                  ? `Confirm Entry IN (${formatTime12h(nowDisplay)})`
                  : `Confirm Out Time (${formatTime12h(nowDisplay)})`}
            </span>
          </button>
        )}

        {/* WhatsApp Group + GPS Location Share Panel */}
        {(() => {
          const baseTarget = lastPunchResult
            ? lastPunchResult
            : hasPunchedIn && todayRecord
              ? {
                  record: todayRecord,
                  eventType: (todayRecord.outTime ? 'out' : 'in') as 'in' | 'out',
                }
              : null;

          if (!baseTarget) return null;

          const activeEventType: 'in' | 'out' =
            selectedShareEvent === 'out' && baseTarget.record.outTime
              ? 'out'
              : selectedShareEvent === 'in'
                ? 'in'
                : baseTarget.eventType;
          const shareTarget = { record: baseTarget.record, eventType: activeEventType };
          const hasBothEvents = Boolean(shareTarget.record.inTime && shareTarget.record.outTime);
          const sourceSelfieForShare =
            activeEventType === 'out'
              ? outSelfieImage || inSelfieImage || capturedImage
              : inSelfieImage || capturedImage;

          const effectiveCoords =
            gpsCoords || extractCoordsFromLocation(shareTarget.record.locationText);
          const waMessage = formatAttendanceWhatsAppMessage({
            schoolName: settings.schoolName,
            profile,
            record: shareTarget.record,
            eventType: shareTarget.eventType,
            coords: effectiveCoords,
            settings,
          });
          const waShareUrl = buildWhatsAppShareUrl(waMessage);
          const groupUrl = settings.whatsappGroupUrl?.trim() || '';
          const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
          const activeCard =
            stampedCard &&
            stampedCard.recordId === shareTarget.record.id &&
            stampedCard.eventType === shareTarget.eventType
              ? stampedCard
              : null;

          const handleCopyMessage = async () => {
            try {
              await navigator.clipboard.writeText(waMessage);
              setCopiedWhatsApp(true);
              window.setTimeout(() => setCopiedWhatsApp(false), 2500);
            } catch {
              // ignore clipboard denial
            }
          };

          const handleDesktopWhatsAppClick = async () => {
            if (!activeCard) return;
            const copiedImg = await copyImageDataUrlToClipboard(activeCard.dataUrl);
            if (copiedImg) {
              setShareStatusNote(
                'Photo copied! WhatsApp is opening — press Ctrl+V inside your school group chat to paste the photo.',
              );
            } else {
              setShareStatusNote(
                'WhatsApp opened with your details & GPS link. Click "Save Photo" to attach the stamped selfie inside WhatsApp.',
              );
            }
          };

          const handleSharePhotoAndData = async () => {
            setShareStatusNote(null);
            setSharingPhoto(true);
            try {
              let cardToShare = activeCard;
              if (!cardToShare && sourceSelfieForShare) {
                const built = await createStampedSelfieCard({
                  selfieDataUrl: sourceSelfieForShare,
                  schoolName: settings.schoolName,
                  profile,
                  record: shareTarget.record,
                  eventType: shareTarget.eventType,
                  coords: effectiveCoords,
                });
                const effectiveCoordsKey = effectiveCoords
                  ? `${effectiveCoords.lat.toFixed(6)},${effectiveCoords.lng.toFixed(6)}`
                  : '';
                cardToShare = {
                  ...built,
                  recordId: shareTarget.record.id,
                  eventType: shareTarget.eventType,
                  coordsKey: effectiveCoordsKey,
                };
                setStampedCard(cardToShare);
              }

              if (cardToShare && canShareFiles(cardToShare.file)) {
                await navigator.share({
                  files: [cardToShare.file],
                  title: `${settings.schoolName} Attendance`,
                  text: waMessage,
                });
                setShareStatusNote('Opened share menu with your stamped selfie photo and GPS details.');
                return;
              }

              if (canNativeShare) {
                await navigator.share({
                  title: `${settings.schoolName} Attendance`,
                  text: waMessage,
                });
                setShareStatusNote('Opened share menu with attendance text and GPS link.');
                return;
              }

              setShareStatusNote(
                'Photo sharing is supported on mobile browsers. On desktop, click Save Photo and attach it in WhatsApp.',
              );
            } catch (shareErr) {
              const errName = shareErr instanceof DOMException ? shareErr.name : '';
              if (errName !== 'AbortError') {
                setShareStatusNote(
                  'Could not open file share menu — save the photo or use Text + GPS below.',
                );
              }
            } finally {
              setSharingPhoto(false);
            }
          };

          return (
            <div className="p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/70 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2 min-w-0">
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                    <MessageCircle className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-sm font-bold text-emerald-950 dark:text-emerald-200">
                      Share Selfie Photo + GPS Data to WhatsApp Group
                    </h4>
                    <p className="text-[11px] text-emerald-800/80 dark:text-emerald-300/80 mt-0.5">
                      {canNativeShare
                        ? 'Tap "Share Photo + Data to WhatsApp" to send your actual selfie photo, time, and GPS link together.'
                        : 'On desktop, WhatsApp web links only accept text — click the WhatsApp button (auto-copies your photo for Ctrl+V) or click Save Photo.'}
                    </p>
                  </div>
                </div>

                {hasBothEvents && (
                  <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedShareEvent('in');
                        setShareStatusNote(null);
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                        activeEventType === 'in'
                          ? 'bg-emerald-600 text-white'
                          : 'text-emerald-900 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/50'
                      }`}
                    >
                      IN Photo
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedShareEvent('out');
                        setShareStatusNote(null);
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                        activeEventType === 'out'
                          ? 'bg-emerald-600 text-white'
                          : 'text-emerald-900 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/50'
                      }`}
                    >
                      OUT Photo
                    </button>
                  </div>
                )}
              </div>

              {shareStatusNote && (
                <div className="p-2.5 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-emerald-200 dark:border-emerald-900/60 text-[11px] font-medium text-emerald-900 dark:text-emerald-200">
                  {shareStatusNote}
                </div>
              )}

              {activeCard && (
                <div className="flex flex-col sm:flex-row gap-3 items-start">
                  <img
                    src={activeCard.dataUrl}
                    alt="Stamped attendance selfie card"
                    className="w-36 sm:w-32 rounded-xl border border-emerald-200 dark:border-emerald-800 shadow-sm shrink-0"
                  />
                  <pre className="flex-1 w-full p-3 rounded-xl bg-white dark:bg-slate-950/80 border border-emerald-100 dark:border-emerald-900/50 text-[11px] leading-relaxed font-sans text-slate-700 dark:text-slate-300 whitespace-pre-wrap break-words max-h-40 overflow-y-auto">
                    {waMessage}
                  </pre>
                </div>
              )}

              {!activeCard && (
                <pre className="p-3 rounded-xl bg-white dark:bg-slate-950/80 border border-emerald-100 dark:border-emerald-900/50 text-[11px] leading-relaxed font-sans text-slate-700 dark:text-slate-300 whitespace-pre-wrap break-words max-h-40 overflow-y-auto">
                  {waMessage}
                </pre>
              )}

              {effectiveCoords ? (
                <a
                  href={buildGoogleMapsUrl(effectiveCoords)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-teal-700 dark:text-teal-400 hover:underline"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  <span>
                    Verify GPS Pin ({effectiveCoords.lat.toFixed(6)}, {effectiveCoords.lng.toFixed(6)})
                  </span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              ) : (
                <button
                  type="button"
                  onClick={detectLocation}
                  disabled={locating}
                  className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  <span>
                    {locating
                      ? 'Detecting GPS location...'
                      : 'No GPS coordinates yet — tap to attach GPS location'}
                  </span>
                </button>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                {canNativeShare ? (
                  <button
                    type="button"
                    disabled={sharingPhoto}
                    onClick={() => void handleSharePhotoAndData()}
                    className="flex-1 min-w-[200px] min-h-[44px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <Share2 className="w-4 h-4 shrink-0" />
                    <span>
                      {sharingPhoto
                        ? 'Preparing Photo...'
                        : activeCard
                          ? 'Share Photo + Data to WhatsApp'
                          : 'Share Details + GPS to WhatsApp'}
                    </span>
                  </button>
                ) : (
                  <a
                    href={waShareUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => void handleDesktopWhatsAppClick()}
                    className="flex-1 min-w-[200px] min-h-[44px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    <MessageCircle className="w-4 h-4 shrink-0" />
                    <span>{activeCard ? 'Copy Photo & Open WhatsApp' : 'Send Text + GPS to WhatsApp'}</span>
                  </a>
                )}

                {activeCard && (
                  <a
                    href={activeCard.dataUrl}
                    download={activeCard.file.name}
                    className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Download className="w-4 h-4" />
                    <span>Save Photo</span>
                  </a>
                )}

                {canNativeShare && (
                  <a
                    href={waShareUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>Text Only</span>
                  </a>
                )}

                <button
                  type="button"
                  onClick={() => void handleCopyMessage()}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedWhatsApp ? (
                    <>
                      <Check className="w-4 h-4 text-emerald-600" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" />
                      <span>Copy</span>
                    </>
                  )}
                </button>

                {groupUrl && (
                  <a
                    href={groupUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[44px] px-3.5 py-2 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-slate-900 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <span>Open School Group</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            </div>
          );
        })()}
      </div>
    </div>
  );
};
