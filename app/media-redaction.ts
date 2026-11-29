export type FaceCover = { x: number; y: number; width: number; height: number };

export function drawFaceCovers(context: CanvasRenderingContext2D, covers: FaceCover[]) {
  const { width, height } = context.canvas;
  context.fillStyle = "#101418";
  for (const cover of covers) {
    const left = Math.floor(cover.x * width);
    const top = Math.floor(cover.y * height);
    const right = Math.ceil((cover.x + cover.width) * width);
    const bottom = Math.ceil((cover.y + cover.height) * height);
    context.fillRect(left, top, right - left, bottom - top);
  }
}

function makeCanvas(width: number, height: number, maxSize: number) {
  const scale = Math.min(1, maxSize / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext("2d", { alpha: false });
  if (!context) throw new Error("This device could not prepare the media editor.");
  return { canvas, context };
}

async function redactPhoto(source: string, covers: FaceCover[]) {
  const image = new Image();
  image.src = source;
  await image.decode();
  const { canvas, context } = makeCanvas(image.naturalWidth, image.naturalHeight, 2400);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  drawFaceCovers(context, covers);
  const output = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("Could not export the covered photo.")), "image/jpeg", 0.92);
  });
  return new File([output], "covered-photo.jpg", { type: "image/jpeg" });
}

async function redactVideo(source: string, covers: FaceCover[]) {
  if (typeof MediaRecorder === "undefined" || !HTMLCanvasElement.prototype.captureStream) {
    throw new Error("This browser cannot export covered video. Try another browser or upload a video you have already edited.");
  }
  const mime = ["video/webm;codecs=vp8", "video/webm", "video/mp4"].find(type => MediaRecorder.isTypeSupported(type));
  if (!mime) throw new Error("This browser does not support an export format for covered video.");

  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  let stream: MediaStream | undefined;
  let recorder: MediaRecorder | undefined;
  let animation = 0;
  let timeout = 0;
  const onVisibility = () => { if (document.hidden) video.dispatchEvent(new Event("error")); };

  try {
    await new Promise<void>((resolve, reject) => {
      video.addEventListener("loadeddata", () => resolve(), { once: true });
      video.addEventListener("error", () => reject(new Error("Could not open the reel for editing.")), { once: true });
      timeout = window.setTimeout(() => reject(new Error("The reel took too long to load.")), 15000);
      video.src = source;
    });
    window.clearTimeout(timeout);
    if (!Number.isFinite(video.duration) || video.duration <= 0 || video.duration > 60) {
      throw new Error("Choose a video up to 60 seconds to apply face covers.");
    }
    const { canvas, context } = makeCanvas(video.videoWidth, video.videoHeight, 1080);
    canvas.width = Math.max(2, Math.round(canvas.width / 2) * 2);
    canvas.height = Math.max(2, Math.round(canvas.height / 2) * 2);
    function draw() {
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      drawFaceCovers(context, covers);
    }
    draw();
    stream = canvas.captureStream(25);
    const capture = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 2500000 });
    recorder = capture;
    const parts: Blob[] = [];
    const result = new Promise<Blob>((resolve, reject) => {
      capture.ondataavailable = event => { if (event.data.size) parts.push(event.data); };
      capture.onerror = () => reject(new Error("Could not export the covered reel."));
      capture.onstop = () => parts.length
        ? resolve(new Blob(parts, { type: mime.split(";")[0] }))
        : reject(new Error("The covered reel could not be recorded."));
      video.onended = () => { if (capture.state !== "inactive") capture.stop(); };
      video.onerror = () => reject(new Error("The reel stopped during export. Keep this tab open and try again."));
      timeout = window.setTimeout(() => reject(new Error("The reel export timed out. Keep this tab open while exporting.")), video.duration * 1000 + 15000);
    });
    function animate() {
      draw();
      animation = window.requestAnimationFrame(animate);
    }
    capture.start();
    document.addEventListener("visibilitychange", onVisibility);
    void video.play().catch(() => {
      video.dispatchEvent(new Event("error"));
    });
    animate();
    const output = await result;
    return new File([output], mime.startsWith("video/mp4") ? "covered-reel.mp4" : "covered-reel.webm", { type: output.type });
  } finally {
    window.clearTimeout(timeout);
    window.cancelAnimationFrame(animation);
    document.removeEventListener("visibilitychange", onVisibility);
    video.pause();
    if (recorder && recorder.state !== "inactive") recorder.stop();
    stream?.getTracks().forEach(track => track.stop());
    video.removeAttribute("src");
    video.load();
  }
}

export async function applyFaceCovers(file: File, format: "post" | "reel", covers: FaceCover[]) {
  if (!covers.length) return file;
  const source = URL.createObjectURL(file);
  try {
    return await (format === "reel" ? redactVideo(source, covers) : redactPhoto(source, covers));
  } finally {
    URL.revokeObjectURL(source);
  }
}
