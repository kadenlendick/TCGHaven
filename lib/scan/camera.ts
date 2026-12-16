export type CameraStart = "live" | "denied" | "missing";

// Web today. A native Expo / VisionCamera class can implement the same methods later.
export interface CardCamera {
  readonly kind: "web" | "native";
  start(): Promise<CameraStart>;
  stop(): void;
  element(): HTMLVideoElement | null;
  grabFrame(maxSide?: number): Promise<ImageData | null>;
  setTorch(on: boolean): Promise<boolean>;
  torchSupported(): boolean;
}

export class WebCardCamera implements CardCamera {
  readonly kind = "web" as const;
  private video: HTMLVideoElement | null = null;
  private stream: MediaStream | null = null;
  private host: HTMLElement | null = null;
  private generation = 0;

  attach(host: HTMLElement) {
    this.host = host;
    if (!this.video) {
      const video = document.createElement("video");
      video.autoplay = true;
      video.muted = true;
      video.playsInline = true;
      video.setAttribute("playsinline", "true");
      video.style.cssText = "position:absolute;inset:0;width:100%;height:100%;object-fit:cover;background:#0A0B0E";
      host.appendChild(video);
      this.video = video;
    }
  }

  element() {
    return this.video;
  }

  async start(): Promise<CameraStart> {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) return "missing";
    if (!window.isSecureContext && location.hostname !== "localhost") return "missing";
    const generation = ++this.generation;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      if (generation !== this.generation) {
        stream.getTracks().forEach((track) => track.stop());
        return "missing";
      }
      this.stream = stream;
      if (this.video) {
        this.video.srcObject = stream;
        await this.video.play();
      }
      return "live";
    } catch (error) {
      const name = (error as { name?: string })?.name;
      if (name === "NotAllowedError" || name === "SecurityError") return "denied";
      return "missing";
    }
  }

  stop() {
    this.generation += 1;
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
    if (this.video) this.video.srcObject = null;
  }

  async grabFrame(maxSide = 1280): Promise<ImageData | null> {
    const video = this.video;
    if (!video || !video.videoWidth) return null;
    const scale = Math.min(1, maxSide / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    canvas.getContext("2d")!.drawImage(video, 0, 0, canvas.width, canvas.height);
    return canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height);
  }

  torchSupported() {
    const track = this.stream?.getVideoTracks()[0];
    const caps = track?.getCapabilities?.() as { torch?: boolean } | undefined;
    return !!caps?.torch;
  }

  async setTorch(on: boolean) {
    const track = this.stream?.getVideoTracks()[0];
    if (!track?.applyConstraints || !this.torchSupported()) return false;
    try {
      await track.applyConstraints({ advanced: [{ torch: on }] } as unknown as MediaTrackConstraints);
      return true;
    } catch {
      return false;
    }
  }
}

export function createCardCamera(): CardCamera {
  return new WebCardCamera();
}
