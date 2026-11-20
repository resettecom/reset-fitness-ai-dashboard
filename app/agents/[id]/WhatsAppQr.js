"use client";

import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { API_URL } from "../../../lib/api";

// The WhatsApp number people message (digits only, country code first, no
// "+"). Defaults to Twilio's shared sandbox number; set the env var to your
// approved sender once you have one. For the sandbox, also set
// NEXT_PUBLIC_WHATSAPP_PREFILL to "join <your-sandbox-code>" so a scan
// opens the chat with the join message already typed.
const WHATSAPP_NUMBER = (process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || "14155238886").replace(/\D/g, "");
const PREFILL = process.env.NEXT_PUBLIC_WHATSAPP_PREFILL || "";

export default function WhatsAppQr() {
  const [copied, setCopied] = useState(false);
  const link = `https://wa.me/${WHATSAPP_NUMBER}${PREFILL ? `?text=${encodeURIComponent(PREFILL)}` : ""}`;
  const webhook = `${API_URL}/whatsapp/twilio`;
  const isLocal = /127\.0\.0\.1|localhost/.test(API_URL);

  async function copyWebhook() {
    try {
      await navigator.clipboard.writeText(webhook);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // clipboard blocked - the URL is selectable text below anyway
    }
  }

  return (
    <div className="card" style={{ marginBottom: 16 }}>
      <h2>Message Riley on WhatsApp</h2>
      <div style={{ display: "flex", gap: 24, alignItems: "flex-start", flexWrap: "wrap" }}>
        <div style={{ background: "#fff", padding: 12, borderRadius: 8, border: "1px solid #e5e5e5" }}>
          <QRCodeSVG value={link} size={168} />
        </div>
        <div style={{ flex: 1, minWidth: 240 }}>
          <div className="sub" style={{ marginBottom: 8 }}>
            Scan with a phone camera to open a WhatsApp chat with +{WHATSAPP_NUMBER}
            {PREFILL ? ` (message "${PREFILL}" pre-filled)` : ""}.
          </div>
          <a href={link} target="_blank" rel="noreferrer" className="btn-link">
            {link}
          </a>

          <div style={{ marginTop: 16, fontWeight: 600, fontSize: 13 }}>Twilio webhook URL</div>
          <div className="sub" style={{ marginBottom: 6 }}>
            Paste into Twilio &rarr; Messaging &rarr; WhatsApp sandbox &rarr; &ldquo;When a message comes in&rdquo; (method POST).
          </div>
          <code style={{ wordBreak: "break-all", fontSize: 12 }}>{webhook}</code>{" "}
          <button className="btn-secondary" onClick={copyWebhook}>
            {copied ? "Copied" : "Copy"}
          </button>
          {isLocal && (
            <div className="error-box" style={{ marginTop: 10 }}>
              This is a local address, which Twilio can&apos;t reach. Use your deployed backend URL (or a tunnel URL) +
              /whatsapp/twilio instead.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
