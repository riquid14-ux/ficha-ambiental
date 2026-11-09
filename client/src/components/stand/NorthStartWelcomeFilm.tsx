import React, { useEffect, useRef, useState } from "react";
import { Play, RotateCcw, Image as ImageIcon } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { NORTHSTART_WELCOME_FILM_URL } from "@shared/northstart-film";
import "./NorthStartWelcomeFilm.css";

const copy = {
  pt: {
    title: "North Start · uma visão de Sines",
    subtitle:
      "Mar, biodiversidade e infraestrutura, ligados numa visão cinematográfica do campus.",
    view: "Ver filme",
    image: "Voltar à imagem",
    replay: "Rever filme",
    hint: "Começa sem som. Pode ativar o áudio nos controlos do vídeo.",
    failed:
      "Não foi possível reproduzir o filme. A página continua disponível; pode voltar a tentar.",
    concept: "Visão cinematográfica · não é uma medição ou registo as-built",
  },
  en: {
    title: "North Start · a vision of Sines",
    subtitle:
      "Ocean, biodiversity and infrastructure, connected in a cinematic vision of the campus.",
    view: "Watch film",
    image: "Return to image",
    replay: "Replay film",
    hint: "Starts muted. You can enable sound in the video controls.",
    failed:
      "The film could not be played. The page remains available; you can try again.",
    concept: "Cinematic vision · not a measurement or an as-built record",
  },
};

export function NorthStartWelcomeFilm({
  poster,
  className = "",
}: {
  poster: string;
  className?: string;
}) {
  const { language } = useLanguage();
  const text = copy[language];
  const videoRef = useRef<HTMLVideoElement>(null);
  const pendingManualPlay = useRef(false);
  const [visible, setVisible] = useState(true);
  const [failed, setFailed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [ended, setEnded] = useState(false);
  const [reducedMotion] = useState(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );

  useEffect(() => {
    if (!visible || reducedMotion) return;
    const video = videoRef.current;
    if (!video) return;
    void video.play().catch(() => {
      /* Native play control remains available. */
    });
    return () => video.pause();
  }, [visible, reducedMotion]);

  const restart = () => {
    pendingManualPlay.current = true;
    setFailed(false);
    setEnded(false);
    setVisible(true);
    const video = videoRef.current;
    if (video) {
      video.currentTime = 0;
      if (failed) video.load();
      pendingManualPlay.current = false;
      void video.play().catch(() => {});
    }
  };

  return (
    <section className={`northstart-film ${className}`} aria-label={text.title}>
      <div className="northstart-film-screen">
        {visible && !failed ? (
          <video
            ref={videoRef}
            src={NORTHSTART_WELCOME_FILM_URL}
            poster={poster}
            controls
            autoPlay={!reducedMotion}
            muted
            playsInline
            preload="metadata"
            aria-label={text.title}
            onLoadedMetadata={() => {
              if (pendingManualPlay.current) {
                pendingManualPlay.current = false;
                void videoRef.current?.play().catch(() => {});
              }
            }}
            onPlaying={() => {
              setPlaying(true);
              setFailed(false);
            }}
            onPause={() => setPlaying(false)}
            onEnded={() => {
              setPlaying(false);
              setEnded(true);
            }}
            onError={() => {
              setFailed(true);
              setPlaying(false);
            }}
          />
        ) : (
          <button
            className="northstart-film-poster"
            type="button"
            onClick={restart}
          >
            <img src={poster} alt="" />
            <span>
              <Play size={30} />
              {text.view}
            </span>
          </button>
        )}
        <button
          className="northstart-film-toggle"
          type="button"
          onClick={
            visible
              ? () => {
                  setVisible(false);
                  setPlaying(false);
                }
              : restart
          }
        >
          {visible ? <ImageIcon size={16} /> : <Play size={16} />}
          {visible ? text.image : text.view}
        </button>
        {ended && visible && (
          <button
            className="northstart-film-replay"
            type="button"
            onClick={restart}
          >
            <RotateCcw size={16} />
            {text.replay}
          </button>
        )}
      </div>
      <footer>
        <h2>{text.title}</h2>
        <p className="northstart-film-subtitle">{text.subtitle}</p>
        <span role={failed ? "status" : undefined}>
          {failed ? text.failed : text.hint}
        </span>
        <small>{text.concept}</small>
      </footer>
      <span className="sr-only" aria-live="polite">
        {playing ? text.title : ""}
      </span>
    </section>
  );
}
