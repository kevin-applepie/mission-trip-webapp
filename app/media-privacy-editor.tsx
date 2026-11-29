"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Shield, Square, Undo2 } from "lucide-react";
import type { FaceCover } from "./media-redaction";

type Point = { x: number; y: number };

function point(event: PointerEvent<HTMLDivElement>): Point {
  const bounds = event.currentTarget.getBoundingClientRect();
  const fraction = (value: number) => Math.min(1, Math.max(0, value));
  return { x: fraction((event.clientX - bounds.left) / bounds.width), y: fraction((event.clientY - bounds.top) / bounds.height) };
}

function rectangle(first: Point, last: Point): FaceCover {
  return {
    x: Math.min(first.x, last.x), y: Math.min(first.y, last.y),
    width: Math.abs(first.x - last.x), height: Math.abs(first.y - last.y)
  };
}

export function PrivacyReminder() {
  return <aside className="privacy-reminder">
    <Shield size={20} aria-hidden="true"/>
    <div><strong>Privacy reminder</strong>
      <p>Please ask before sharing identifiable photos or videos, especially when children are pictured. If you’re unsure, cover faces and review names, voices, and other identifying details before posting.</p>
      <a href="https://www.pdpc.gov.sg/-/media/Files/PDPC/PDF-Files/Advisory-Guidelines/AG-on-Selected-Topics/Advisory-Guidelines-on-the-PDPA-for-Selected-Topics-4-Oct-2021.pdf" target="_blank" rel="noopener noreferrer">Singapore PDPA guidance</a>
    </div>
  </aside>;
}

export function MediaPrivacyEditor({ file, reel, covers, onChange, busy, coveredPreview, onPreview }: {
  file: File; reel: boolean; covers: FaceCover[]; onChange: (covers: FaceCover[]) => void; busy: boolean;
  coveredPreview: File | null; onPreview: () => void;
}) {
  const [source, setSource] = useState("");
  const [dimensions, setDimensions] = useState<{ width: number; height: number }>();
  const [duration, setDuration] = useState(0);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState(false);
  const [selected, setSelected] = useState(0);
  const [draft, setDraft] = useState<FaceCover>();
  const start = useRef<Point | undefined>(undefined);
  const video = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const url = URL.createObjectURL(file);
    setSource(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  useEffect(() => { if (busy) video.current?.pause(); }, [busy]);

  function addCover(cover: FaceCover) {
    onChange([...covers, cover]);
    setSelected(covers.length);
  }

  const selectedCover = covers[selected];
  return <details className="profile-disclosure media-privacy-editor">
    <summary>Cover faces</summary>
    <div className="stack">
      <p className="muted">{reel ? "Pause at different points and cover every area the faces move through. Each cover stays in place for the whole reel. Covered reels are exported without original audio, and your selected background music remains available." :
        "Draw a solid cover over each face you want to obscure. Review the photo before publishing."}</p>
      {error && <small role="alert">This file could not be previewed.</small>}
      {source && !error && <div className="mask-preview" style={dimensions ? {
        width: Math.min(dimensions.width, 420 * dimensions.width / dimensions.height),
        aspectRatio: dimensions.width + "/" + dimensions.height
      } : undefined}>
        {reel ? <video ref={video} src={source} muted playsInline preload="metadata"
          onLoadedMetadata={event => {
            const item = event.currentTarget;
            setDimensions({ width: item.videoWidth, height: item.videoHeight });
            setDuration(Number.isFinite(item.duration) ? item.duration : 0);
          }} onTimeUpdate={event => setTime(event.currentTarget.currentTime)}
          onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)}
          onError={() => setError(true)}/> :
          <img src={source} alt="Photo preview" onLoad={event => setDimensions({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })}
            onError={() => setError(true)}/>}
        {dimensions && <div className="mask-overlay" aria-hidden="true"
          onPointerDown={event => {
            if (busy || event.button !== 0) return;
            video.current?.pause();
            start.current = point(event);
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={event => { if (start.current) setDraft(rectangle(start.current, point(event))); }}
          onPointerUp={event => {
            if (!start.current) return;
            const cover = rectangle(start.current, point(event));
            start.current = undefined;
            setDraft(undefined);
            if (cover.width >= .02 && cover.height >= .02) addCover(cover);
          }}
          onPointerCancel={() => { start.current = undefined; setDraft(undefined); }}>
          {[...covers, ...(draft ? [draft] : [])].map((cover, index) => <span key={index} className="mask-box" style={{
            left: cover.x * 100 + "%", top: cover.y * 100 + "%",
            width: cover.width * 100 + "%", height: cover.height * 100 + "%"
          }}/>)}
        </div>}
      </div>}
      {reel && duration > 0 && <div className="row wrap">
        <button className="outline" type="button" disabled={busy} onClick={() => {
          if (playing) video.current?.pause();
          else void video.current?.play().catch(() => setError(true));
        }}>{playing ? "Pause preview" : "Play preview"}</button>
        <label className="mask-scrubber">Reel position<input type="range" min={0} max={duration} step=".05"
          value={time} disabled={busy} onChange={event => {
            if (!video.current) return;
            video.current.pause();
            video.current.currentTime = Number(event.target.value);
            setTime(video.current.currentTime);
          }}/></label>
      </div>}
      {dimensions && <div className="row wrap">
        <button type="button" className="outline" disabled={busy} onClick={() => addCover({ x: .38, y: .35, width: .24, height: .2 })}><Square size={16}/> Add cover</button>
        {covers.length > 0 && <button type="button" className="text-button" disabled={busy} onClick={() => {
          onChange(covers.filter((_, index) => index !== selected));
          setSelected(Math.max(0, selected - 1));
        }}><Undo2 size={16}/> Remove selected cover</button>}
      </div>}
      {selectedCover && <div className="mask-controls">
        {covers.length > 1 && <label>Cover to adjust<select value={selected} disabled={busy} onChange={event => setSelected(Number(event.target.value))}>
          {covers.map((_, index) => <option key={index} value={index}>Cover {index + 1}</option>)}
        </select></label>}
        <div className="profile-fields">
          {([
            ["x", "Horizontal position", 0, 1 - selectedCover.width],
            ["y", "Vertical position", 0, 1 - selectedCover.height],
            ["width", "Cover width", .02, 1 - selectedCover.x],
            ["height", "Cover height", .02, 1 - selectedCover.y]
          ] as const).map(([key, label, min, max]) => <label key={key}>{label}
            <input type="range" min={min} max={max} step="any" value={selectedCover[key]} disabled={busy}
              onChange={event => {
                const amount = Number(event.target.value);
                onChange(covers.map((cover, index) => index === selected ? { ...cover, [key]: amount } : cover));
              }}/>
          </label>)}
        </div>
      </div>}
      {covers.length > 0 && <div><button className="outline" type="button" disabled={busy} onClick={onPreview}>Preview covered copy</button></div>}
      {coveredPreview && <CoveredPreview file={coveredPreview} reel={reel}/>}
    </div>
  </details>;
}

function CoveredPreview({ file, reel }: { file: File; reel: boolean }) {
  const [source, setSource] = useState("");
  useEffect(() => {
    const url = URL.createObjectURL(file);
    setSource(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return source && <div className="covered-preview">
    {reel ? <video src={source} controls playsInline aria-label="Covered video preview"/> : <img src={source} alt="Covered photo preview"/>}
  </div>;
}
