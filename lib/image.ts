/**
 * Rewrites Cloudinary delivery URLs so browsers only download an
 * appropriately sized, modern-format image instead of the full original.
 */
export function optimizedImage(url?: string | null, width = 800): string {
  if (!url) return "";
  if (!url.startsWith("http")) return url;
  if (!url.includes("res.cloudinary.com") || !url.includes("/image/upload/")) return url;

  const [base, rest] = url.split("/image/upload/");
  if (!base || !rest) return url;

  const [firstSegment, ...remainingSegments] = rest.split("/");
  const tokens = (firstSegment || "").split(",");
  const hasTransformations = tokens.some((token) =>
    /^(?:f_|q_|w_\d+$|h_\d+$|c_|dpr_|pg_\d+$|so_\d+$|ar_|g_|e_|fl_)/.test(token),
  );
  const preserved = hasTransformations ? tokens : [];
  const hasCrop = preserved.some((token) => /^c_/.test(token));
  const transformations = [
    "f_auto",
    "q_auto",
    `w_${width}`,
    ...preserved.filter((token) => !/^(?:f_|q_|w_\d+$)/.test(token)),
    ...(hasCrop ? [] : ["c_limit"]),
  ];
  const path = hasTransformations ? remainingSegments.join("/") : rest;

  return `${base}/image/upload/${transformations.join(",")}/${path}`;
}

export function responsiveImageSet(url?: string | null, widths: number[] = [360, 640, 960]): string | undefined {
  if (!url || !url.includes("res.cloudinary.com") || !url.includes("/image/upload/")) return undefined;

  const [base, rest] = url.split("/image/upload/");
  if (!base || !rest) return undefined;

  return widths
    .map((width) => {
      const [firstSegment, ...remainingSegments] = rest.split("/");
      const transformations = firstSegment.split(",");
      const hasTransformations = transformations.some((value) =>
        /^(?:f_auto|q_auto(?::[^,]+)?|w_\d+|c_limit)$/.test(value),
      );

      if (!hasTransformations) return `${optimizedImage(url, width)} ${width}w`;

      const sizedTransformations = transformations.some((value) => /^w_\d+$/.test(value))
        ? transformations.map((value) => (/^w_\d+$/.test(value) ? `w_${width}` : value))
        : [...transformations, `w_${width}`];
      return `${base}/image/upload/${sizedTransformations.join(",")}/${remainingSegments.join("/")} ${width}w`;
    })
    .join(", ");
}
