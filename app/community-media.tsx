"use client";

import { useEffect, useRef, useState } from "react";
import { Film, Volume2, VolumeX } from "lucide-react";
import { client, value, type Post } from "./data";

export const topics = [
  ["construction", "Construction and infrastructure", "#ConstructionAndInfrastructure"],
  ["healthcare", "Healthcare", "#Healthcare"],
  ["translation", "Linguistics and translation", "#LinguisticsAndTranslation"],
  ["education", "Education and discipleship", "#EducationAndDiscipleship"],
  ["community-development", "Community development and justice", "#CommunityDevelopmentAndJustice"],
  ["care-ministries", "Relational and care ministries", "#RelationalAndCareMinistries"]
] as const;

export const tracks = [
  ["quiet-morning", "Quiet Morning · soft keys"],
  ["open-road", "Open Road · bright acoustic-style rhythm"],
  ["steady-hope", "Steady Hope · gentle ambient pads"]
] as const;

const photoTypes = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const reelTypes = { "video/mp4": "mp4", "video/webm": "webm" };
export const mediaAccept = { post: Object.keys(photoTypes).join(","), reel: Object.keys(reelTypes).join(",") };
export const mediaBucket = "community-media";

export async function uploadCommunityMedia(file: File, format: Post["format"], identity: string) {
  const extensions: Record<string, string> = format === "reel" ? reelTypes : photoTypes;
  const extension = extensions[file.type];
  if (!extension) throw new Error(format === "reel" ? "Choose an MP4 or WebM video." : "Choose a JPEG, PNG or WebP photo.");
  if (file.size > 25 * 1024 * 1024) throw new Error("Choose a file under 25 MB.");
  const path = identity + "/" + crypto.randomUUID() + "." + extension;
  value(await client().storage.from(mediaBucket).upload(path, file, { contentType: file.type, cacheControl: "60" }));
  return path;
}

export function TrackPreview({ track }: { track: string }) {
  if (!tracks.some(([id]) => id === track)) return null;
  return <audio key={track} className="track-preview" controls preload="none" src={"/music/" + track + ".wav"}/>;
}

export function CommunityMedia({ post }: { post: Pick<Post, "format" | "media_path" | "media_alt" | "music" | "title"> }) {
  const [source, setSource] = useState("");
  const [error, setError] = useState(false);
  const [requested, setRequested] = useState(post.format === "post");
  const [attempt, setAttempt] = useState(0);
  const [sound, setSound] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const reel = post.format === "reel";
  const soundtrack = tracks.find(([id]) => id === post.music);

  useEffect(() => {
    if (!post.media_path || !requested) return;
    let active = true;
    void client().storage.from(mediaBucket).createSignedUrl(post.media_path, 180).then(result => {
      if (!active) return;
      if (result.error || !result.data) setError(true);
      else setSource(result.data.signedUrl);
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [post.media_path, requested, attempt]);

  useEffect(() => {
    const player = audio.current;
    return () => { player?.pause(); };
  }, [source, soundtrack, error]);

  if (!post.media_path) return null;

  function syncMusic(play: boolean) {
    if (!video.current || !audio.current) return;
    if (!play) {
      audio.current.pause();
      return;
    }
    if (Number.isFinite(audio.current.duration)) audio.current.currentTime = video.current.currentTime % audio.current.duration;
    void audio.current.play().catch(() => setSound(false));
  }

  return <div className={"community-media" + (reel ? " reel-media" : "")}>
    {error ? <div className="media-error"><p role="status">This media is unavailable.</p>
      <button type="button" className="outline" onClick={() => { setSource(""); setError(false); setAttempt(attempt + 1); }}>Retry</button>
    </div> : !requested ?
      <button type="button" className="outline" onClick={() => setRequested(true)}><Film size={20}/> Load reel</button> :
      !source ? <p role="status">Loading media…</p> :
      reel ? <div className="reel-player">
        <video ref={video} src={source} controls playsInline preload="metadata" aria-label={post.title}
          onError={() => { syncMusic(false); setError(true); }} onPlaying={() => { if (sound) syncMusic(true); }}
          onPause={() => syncMusic(false)} onWaiting={() => syncMusic(false)} onEnded={() => syncMusic(false)}
          onSeeking={() => { if (sound && !video.current?.paused) syncMusic(true); }}/>
        {soundtrack && <>
          <audio ref={audio} src={"/music/" + soundtrack[0] + ".wav"} loop preload="metadata"/>
          <button type="button" className="outline reel-sound" aria-pressed={sound} onClick={() => {
            if (audio.current) audio.current.volume = 0.35;
            if (sound) syncMusic(false);
            else if (!video.current?.paused) syncMusic(true);
            setSound(!sound);
          }}>{sound ? <Volume2 size={17}/> : <VolumeX size={17}/>} {soundtrack[1]}</button>
        </>}
      </div> : <img src={source} alt={post.media_alt || post.title} loading="lazy" onError={() => setError(true)}/>}
  </div>;
}
