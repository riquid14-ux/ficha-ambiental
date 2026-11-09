import React from "react";
import { NORTHSTART_IMAGES } from "@shared/northstart-brand";
import "./northstart-brand.css";

export function NorthStartBrand({
  variant = "logo",
  onDark,
  className = "",
}: {
  variant?: "logo" | "by" | "icon" | "cobrand";
  onDark?: boolean;
  className?: string;
}) {
  const light =
    variant === "icon"
      ? NORTHSTART_IMAGES.small48
      : variant === "by"
        ? NORTHSTART_IMAGES.byLight
        : variant === "cobrand"
          ? NORTHSTART_IMAGES.cobrandLight
          : NORTHSTART_IMAGES.logoLight;
  const dark =
    variant === "icon"
      ? NORTHSTART_IMAGES.small48
      : variant === "by"
        ? NORTHSTART_IMAGES.byDark
        : NORTHSTART_IMAGES.logoDark;
  const alt =
    variant === "by" || variant === "cobrand"
      ? "North Start · Start Campus"
      : "North Start";
  return (
    <span
      className={`northstart-brand northstart-brand--${variant} ${className}`}
    >
      {onDark !== undefined ? (
        <img src={onDark ? dark : light} alt={alt} decoding="async" />
      ) : (
        <>
          <img
            className="northstart-brand__light"
            src={light}
            alt={alt}
            decoding="async"
          />
          <img
            className="northstart-brand__dark"
            src={dark}
            alt={alt}
            decoding="async"
          />
        </>
      )}
    </span>
  );
}
