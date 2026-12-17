import { useEffect, useState, type ImgHTMLAttributes } from "react";
import { apiRepository, resolveApiBaseUrl, resolveMediaUrl } from "@/adapters/apiRepository";

type RecipeCoverProps = ImgHTMLAttributes<HTMLImageElement> & {
  src: string;
  invite?: { eventId: string; token: string };
};

export function RecipeCover({ src, invite, ...props }: RecipeCoverProps) {
  const [image, setImage] = useState<{ source: string; url: string }>();
  const { eventId, token } = invite ?? {};
  const internal = /^\/api\/media\/[a-f0-9]{64}\.(jpg|png|webp)$/.test(src);

  // Only send credentials to the configured API and keep them out of image URLs.
  useEffect(() => {
    if (!internal) return;
    const controller = new AbortController();
    let objectUrl: string | undefined;
    const headers = new Headers();
    const url = resolveApiBaseUrl() + src.slice("/api".length);
    if (token) headers.set("X-Invite-Token", token);
    else headers.set("Authorization", "Bearer " + apiRepository.getAuthToken());
    const query = eventId ? "?eventId=" + encodeURIComponent(eventId) : "";
    void fetch(url + query, { headers, signal: controller.signal, redirect: "error", cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) return;
        const blob = await response.blob();
        if (controller.signal.aborted) return;
        objectUrl = URL.createObjectURL(blob);
        setImage({ source: src, url: objectUrl });
      })
      .catch(() => { /* Missing covers leave the dish title visible. */ });
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [src, internal, eventId, token]);

  const url = internal ? image?.source === src && image.url : resolveMediaUrl(src);
  return url ? <img {...props} src={url} /> : null;
}
