"use client";

import { useState } from "react";
import { Copy, Share2 } from "lucide-react";

export function CommunityShare({ id, title }: { id: string; title: string }) {
  const [origin, setOrigin] = useState("");
  const [feedback, setFeedback] = useState("");
  const permalink = origin ? new URL("/community/" + id, origin).href : "";
  const isLocal = origin && ["localhost", "127.0.0.1", "[::1]"].includes(new URL(origin).hostname);

  async function copy() {
    try {
      await navigator.clipboard.writeText(permalink);
      setFeedback("Link copied.");
    } catch {
      setFeedback("Select and copy the link from the field above.");
    }
  }

  return <details className="community-share" onToggle={event => {
    if (event.currentTarget.open) setOrigin(window.location.origin);
    else setFeedback("");
  }}>
    <summary><Share2 size={17}/> Share</summary>
    {permalink && <div className="stack share-panel">
      <label>Post link<input value={permalink} readOnly onFocus={event => event.currentTarget.select()}/></label>
      <div className="row wrap">
        <a className="outline" href={"https://wa.me/?text=" + encodeURIComponent(title + "\n" + permalink)}
          target="_blank" rel="noopener noreferrer">Share on WhatsApp</a>
        <a className="outline" href={"https://t.me/share/url?url=" + encodeURIComponent(permalink) + "&text=" + encodeURIComponent(title)}
          target="_blank" rel="noopener noreferrer">Share on Telegram</a>
        <button type="button" className="outline" onClick={() => void copy()}><Copy size={16}/> Copy link</button>
        {typeof navigator.share === "function" && <button type="button" className="outline" onClick={() => {
          void navigator.share({ title, url: permalink }).catch(error => {
            if (error.name !== "AbortError") setFeedback("Could not open device sharing. You can copy the link instead.");
          });
        }}>More apps</button>}
      </div>
      <div className="row wrap">
        <a className="outline" href={"https://www.facebook.com/sharer/sharer.php?u=" + encodeURIComponent(permalink)}
          target="_blank" rel="noopener noreferrer">Share on Facebook</a>
        <a className="outline" href="https://www.instagram.com/" target="_blank" rel="noopener noreferrer">Open Instagram</a>
      </div>
      <small>For other messaging apps, copy the link and paste it into a chat. You can also use the link in an Instagram Stories sticker.</small>
      {isLocal && <small>This link opens on this computer. Share from a public Selah deployment for others to access it.</small>}
      {feedback && <small role="status">{feedback}</small>}
    </div>}
  </details>;
}
