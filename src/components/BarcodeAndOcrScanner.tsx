import { useEffect, useRef, useState } from 'react';
import { Camera, FileImage, RefreshCw, ScanBarcode, Sparkles, StopCircle, Type } from 'lucide-react';
import { BrowserMultiFormatReader, type IScannerControls } from '@zxing/browser';
import { extractExpiryFromOcrText } from '../lib/codeParser';

interface BarcodeAndOcrScannerProps {
  mode: 'barcode' | 'ocr';
  onBarcodeDetected: (rawText: string) => void;
  onOcrExtracted: (result: {
    expiryDate?: string;
    mfgDate?: string;
    batchNumber?: string;
    matchedSnippet?: string;
    rawText: string;
  }) => void;
}

export function BarcodeAndOcrScanner({
  mode,
  onBarcodeDetected,
  onOcrExtracted,
}: BarcodeAndOcrScannerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const readerRef = useRef<BrowserMultiFormatReader | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrProgress, setOcrProgress] = useState(0);
  const [manualLabelText, setManualLabelText] = useState('');

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  useEffect(() => {
    stopCamera();
    setErrorMessage('');
    setStatusMessage('');
  }, [mode]);

  function stopCamera() {
    if (controlsRef.current) {
      try {
        controlsRef.current.stop();
      } catch {
        // ignore cleanup error
      }
      controlsRef.current = null;
    }
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach((t) => t.stop());
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }

  async function startCamera(deviceIdOverride?: string) {
    setErrorMessage('');
    setStatusMessage('Initializing camera...');
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setErrorMessage('Camera access is not supported in this browser. Upload a photo or use sample test codes below.');
        setStatusMessage('');
        return;
      }

      const available = await BrowserMultiFormatReader.listVideoInputDevices();
      setDevices(available);
      const chosenId =
        deviceIdOverride ||
        selectedDeviceId ||
        available.find((d) => /back|rear|environment/i.test(d.label))?.deviceId ||
        available[0]?.deviceId ||
        '';
      if (chosenId) setSelectedDeviceId(chosenId);

      const reader = new BrowserMultiFormatReader();
      readerRef.current = reader;

      if (!videoRef.current) return;
      setCameraActive(true);
      setStatusMessage(
        mode === 'barcode'
          ? 'Point camera at an EAN/UPC barcode, QR code, or GS1 DataMatrix...'
          : 'Frame the printed EXP / BEST BEFORE date clearly, then tap Capture Frame.'
      );

      if (mode === 'barcode') {
        const controls = await reader.decodeFromVideoDevice(
          chosenId || undefined,
          videoRef.current,
          (result) => {
            if (result) {
              const text = result.getText();
              setStatusMessage(`Detected: ${text}`);
              stopCamera();
              onBarcodeDetected(text);
            }
          }
        );
        controlsRef.current = controls;
      } else {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: chosenId ? { deviceId: { exact: chosenId } } : { facingMode: 'environment' },
        });
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
    } catch (err) {
      stopCamera();
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMessage(
        msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('denied')
          ? 'Camera permission was blocked. Allow camera access or upload an image below.'
          : 'No live camera detected in this environment. Upload a package image or test a sample scan below.'
      );
      setStatusMessage('');
    }
  }

  async function runOcrOnSource(source: string | Blob) {
    setOcrLoading(true);
    setOcrProgress(0);
    setErrorMessage('');
    setStatusMessage('Reading printed date with OCR...');
    try {
      const { createWorker } = await import('tesseract.js');
      const worker = await createWorker('eng', 1, {
        logger: (m) => {
          if (m.status === 'recognizing text' && typeof m.progress === 'number') {
            setOcrProgress(Math.round(m.progress * 100));
          }
        },
      });
      const {
        data: { text },
      } = await worker.recognize(source);
      await worker.terminate();

      const extracted = extractExpiryFromOcrText(text);
      if (!extracted.expiryDate) {
        setStatusMessage('OCR finished, but no clear expiry date was matched. Review extracted text or enter manually.');
      } else {
        setStatusMessage(`Extracted expiry date: ${extracted.expiryDate}`);
      }
      onOcrExtracted({ ...extracted, rawText: text.trim() });
    } catch (err) {
      setErrorMessage('OCR scan failed. Try pasting the printed date text directly below.');
      setStatusMessage('');
    } finally {
      setOcrLoading(false);
    }
  }

  async function captureCameraFrameForOcr() {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    stopCamera();
    if (blob) {
      await runOcrOnSource(blob);
    }
  }

  async function handleFileUpload(file: File | undefined) {
    if (!file) return;
    setErrorMessage('');
    if (mode === 'barcode') {
      const objectUrl = URL.createObjectURL(file);
      setStatusMessage('Scanning barcode from uploaded image...');
      try {
        const reader = new BrowserMultiFormatReader();
        const res = await reader.decodeFromImageUrl(objectUrl);
        const text = res.getText();
        setStatusMessage(`Detected barcode: ${text}`);
        onBarcodeDetected(text);
      } catch {
        setErrorMessage('Could not read a barcode from that image. Ensure the bars or QR code are sharp and well-lit.');
        setStatusMessage('');
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    } else {
      await runOcrOnSource(file);
    }
  }

  function handlePasteLabelExtract() {
    if (!manualLabelText.trim()) return;
    const extracted = extractExpiryFromOcrText(manualLabelText);
    if (extracted.expiryDate) {
      setStatusMessage(`Extracted expiry date: ${extracted.expiryDate}`);
      setErrorMessage('');
    } else {
      setStatusMessage('');
      setErrorMessage('Could not detect a valid date in that label text. Try formats like "EXP 15/08/2027" or "MFG 01/26 +12M".');
    }
    onOcrExtracted({ ...extracted, rawText: manualLabelText.trim() });
  }

  return (
    <div className="scanner-panel">
      <div className="scanner-controls">
        {!cameraActive ? (
          <button
            id="btn-start-camera"
            type="button"
            className="btn btn-primary"
            onClick={() => startCamera()}
          >
            <Camera size={16} />
            {mode === 'barcode' ? 'Start Live Camera Scan' : 'Open Camera for Label'}
          </button>
        ) : (
          <>
            {mode === 'ocr' && (
              <button
                id="btn-capture-ocr-frame"
                type="button"
                className="btn btn-accent"
                onClick={captureCameraFrameForOcr}
              >
                <Sparkles size={16} />
                Capture & Read Date
              </button>
            )}
            <button
              id="btn-stop-camera"
              type="button"
              className="btn btn-secondary"
              onClick={stopCamera}
            >
              <StopCircle size={16} />
              Stop Camera
            </button>
          </>
        )}

        <label className="btn btn-secondary file-upload-btn" htmlFor="scanner-file-input">
          <FileImage size={16} />
          {mode === 'barcode' ? 'Upload Barcode Photo' : 'Upload Label Photo'}
          <input
            id="scanner-file-input"
            type="file"
            accept="image/*"
            capture="environment"
            onChange={(e) => handleFileUpload(e.target.files?.[0])}
          />
        </label>

        {devices.length > 1 && (
          <button
            id="btn-switch-camera"
            type="button"
            className="btn btn-ghost"
            onClick={() => {
              const idx = devices.findIndex((d) => d.deviceId === selectedDeviceId);
              const next = devices[(idx + 1) % devices.length];
              if (next) {
                setSelectedDeviceId(next.deviceId);
                startCamera(next.deviceId);
              }
            }}
          >
            <RefreshCw size={15} />
            Switch Lens
          </button>
        )}
      </div>

      {cameraActive && (
        <div className="camera-viewport">
          <video ref={videoRef} className="camera-video" playsInline muted />
          <div className="camera-reticle" aria-hidden="true">
            <span className="reticle-label">
              {mode === 'barcode' ? 'Align Barcode / QR inside frame' : 'Align EXP / Best Before date'}
            </span>
          </div>
        </div>
      )}

      {ocrLoading && (
        <div className="scanner-status-bar">
          <span>Recognizing label text... {ocrProgress}%</span>
          <div className="progress-track">
            <div className="progress-fill" style={{ width: `${ocrProgress}%` }} />
          </div>
        </div>
      )}

      {statusMessage && <p className="scanner-info">{statusMessage}</p>}
      {errorMessage && (
        <p className="scanner-error" role="alert">
          {errorMessage}
        </p>
      )}

      {mode === 'barcode' ? (
        <div className="quick-test-strip">
          <span className="quick-test-label">
            <ScanBarcode size={14} /> Instant Sample Barcodes:
          </span>
          <button
            type="button"
            className="chip-btn"
            onClick={() => onBarcodeDetected('8901262010016')}
          >
            Amul Milk (8901262010016)
          </button>
          <button
            type="button"
            className="chip-btn"
            onClick={() => onBarcodeDetected('8906000012345')}
          >
            Dolo-650 (8906000012345)
          </button>
          <button
            type="button"
            className="chip-btn"
            onClick={() => onBarcodeDetected('(01)08901058000290(17)270415(10)MG92')}
          >
            GS1-128 Maggi + Expiry
          </button>
        </div>
      ) : (
        <div className="ocr-text-fallback">
          <label htmlFor="ocr-paste-input" className="field-label">
            <Type size={14} /> Or paste / type printed label text to auto-extract date:
          </label>
          <div className="inline-input-row">
            <input
              id="ocr-paste-input"
              type="text"
              className="text-input"
              placeholder="e.g. B.NO DL884 MFG 01/2026 EXP 18 OCT 2027"
              value={manualLabelText}
              onChange={(e) => setManualLabelText(e.target.value)}
            />
            <button
              id="btn-extract-ocr-text"
              type="button"
              className="btn btn-secondary"
              onClick={handlePasteLabelExtract}
            >
              Extract Date
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
