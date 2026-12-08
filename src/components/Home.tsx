"use client";
import { useEffect, useState } from "react";
import { Dict, Lang } from "@/game/i18n";
import { FOODS, COAL_PENALTY, GOLDEN_MULT, POOL_SIZE, GOLDEN_COUNT, SNOW_STUN, COMBO_STEP, COMBO_INC, COMBO_MAX } from "@/game/config";
import { spriteDataUrl } from "@/game/sprites";
import { fetchPrize, PrizeSetting, Profile } from "@/lib/client";
import Avatar from "./Avatar";
import QrModal from "./QrModal";

const FLOAT = ["macadamia", "pistachio", "mango", "cashew", "fig", "almond"] as const;

export default function Home({ profile, t, lang, onPlay, onBoard, onProfile }: {
  profile: Profile; t: Dict; lang: Lang; onPlay: () => void; onBoard: () => void; onProfile: () => void;
}) {
  const [imgs, setImgs] = useState<Record<string, string>>({});
  const [qr, setQr] = useState(false);
  const [prize, setPrize] = useState<PrizeSetting | null>(null);
  useEffect(() => { let on = true; fetchPrize().then((p) => on && setPrize(p)); return () => { on = false; }; }, []);
  useEffect(() => {
    const m: Record<string, string> = {};
    for (const f of FOODS) m[f.id] = spriteDataUrl(f.id);
    m.gold = spriteDataUrl("almond", true);
    setImgs(m);
  }, []);
  const sorted = [...FOODS].sort((a, b) => b.points - a.points);
  const num = (n: number) => String(n).replace(".", lang === "el" ? "," : ".");
  const mult = num(GOLDEN_MULT);
  return (
    <div className="screen">
      <div className="tag">{t.partyTag}</div>
      <h1 className="title display">{t.appTitle}</h1>
      <div className="subtitle display">{t.appSub}</div>

      <div className="floaters">
        {FLOAT.map((id, i) => (
          <img key={id} src={imgs[id]} alt="" style={{ left: `${4 + i * 17}%`, top: i % 2 ? 12 : 0, animationDelay: `${i * 0.4}s`, ["--r" as string]: `${i % 2 ? 10 : -10}deg` }} />
        ))}
      </div>

      <div className="hero">
        <Avatar src={profile.avatar} size={84} />
        <div style={{ minWidth: 0 }}>
          <div className="hello">{t.hello},</div>
          <div className="nick display">{profile.nickname}</div>
        </div>
      </div>

      {prize?.enabled && (lang === "el" ? prize.el : prize.en) && (
        <div className="prize" role="note"><span className="gift">🎁</span><b>{lang === "el" ? prize.el : prize.en}</b></div>
      )}

      <div className="menu">
        <button className="btn big" onClick={onPlay}>▶ {t.play}</button>
        <div className="row">
          <button className="btn ghost" onClick={onBoard}>🏆 {t.leaderboard}</button>
          <button className="btn ghost" onClick={onProfile}>📸 {t.editProfile}</button>
        </div>
        <button className="btn ghost" onClick={() => setQr(true)}>📱 {t.invite} · QR</button>
      </div>

      <div className="card rules">
        <h3 className="display">{t.rulesTitle}</h3>
        <ul>
          <li><span>👆</span><span>{t.howTo}</span></li>
          <li><img src={imgs.gold} alt="" /><span>{lang === "el" ? `Χρυσό αντικείμενο: όλο το σκορ σου ×${mult} (${GOLDEN_COUNT} ανά παιχνίδι)!` : `Golden item: your whole score ×${mult} (${GOLDEN_COUNT} per game)!`}</span></li>
          <li><span style={{ fontSize: 26 }}>🔥</span><span>{lang === "el" ? `Φλεγόμενο κάρβουνο: απόφυγέ το ή χάνεις ${COAL_PENALTY} πόντους.` : `Flaming coal: dodge it or lose ${COAL_PENALTY} points.`}</span></li>
          <li><span style={{ fontSize: 26 }}>❄️</span><span>{lang === "el" ? `Χιονόμπαλα: παγώνει το καλάθι σου για ${num(SNOW_STUN)} δ – χωρίς απώλεια πόντων.` : `Snowball: freezes your basket for ${num(SNOW_STUN)} s – but costs no points.`}</span></li>
          <li><span style={{ fontSize: 26 }}>✦</span><span>{lang === "el" ? `Combo: κάθε ${COMBO_STEP} συνεχόμενα πιασίματα +${num(COMBO_INC)} στον πολλαπλασιαστή (έως ×${num(COMBO_MAX)}). Κάρβουνα και χαμένα τον μηδενίζουν.` : `Combo: every ${COMBO_STEP} catches in a row adds +${num(COMBO_INC)} to your multiplier (max ×${num(COMBO_MAX)}). Coals and misses reset it.`}</span></li>
          <li><span style={{ fontSize: 24 }}>⚖️</span><span>{lang === "el" ? `Όλοι παίζουν με την ίδια ακριβώς δεξαμενή ${POOL_SIZE} αντικειμένων – δίκαιο για όλους.` : `Everyone plays the exact same pool of ${POOL_SIZE} items – fair for all.`}</span></li>
        </ul>
        <div className="pts">
          {sorted.map((f) => (
            <div className="p" key={f.id}>
              <img src={imgs[f.id]} alt="" />
              <div><b>{f.points} {t.pts}</b>{f.name[lang]}</div>
            </div>
          ))}
        </div>
      </div>
      {qr && <QrModal t={t} onClose={() => setQr(false)} />}
    </div>
  );
}
