"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, ShieldCheck, AlertCircle } from "lucide-react";
import { teams, APPWRITE_ADMIN_TEAM_ID } from "@/lib/appwrite/client";

export default function AdminInvitationPage() {
  const router = useRouter();
  const started = useRef(false);
  const [message, setMessage] = useState("Verifying your ANBENE admin invitation…");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    const params = new URLSearchParams(window.location.search);
    const membershipId = params.get("membershipId");
    const userId = params.get("userId");
    const secret = params.get("secret");

    if (!membershipId || !userId || !secret) {
      // URL validation runs after mount because invitation secrets exist only in the browser location.
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Reports invalid query parameters on a static route.
      setFailed(true);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Reports invalid query parameters on a static route.
      setMessage("This invitation link is incomplete or has expired. Ask the ANBENE owner to send a new invitation.");
      return;
    }

    void teams.updateMembershipStatus({
      teamId: APPWRITE_ADMIN_TEAM_ID,
      membershipId,
      userId,
      secret,
    }).then(() => {
      setMessage("Invitation accepted. Opening the admin dashboard…");
      router.replace("/admin/");
    }).catch((error: unknown) => {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : "We could not accept this invitation. Please ask the owner for a new one.");
    });
  }, [router]);

  return (
    <main className="admin-auth-page">
      <section className="admin-auth-card">
        <div className="admin-brand-mark"><ShieldCheck size={28} /></div>
        <p className="admin-eyebrow">ANBENE TEAM ACCESS</p>
        <h1>{failed ? "Invitation issue" : "Joining ANBENE"}</h1>
        <p className="admin-muted">{message}</p>
        {!failed ? <LoaderCircle className="admin-spin" size={22} /> : <AlertCircle size={22} color="#b84b3d" />}
      </section>
    </main>
  );
}
