/** Isolates the Latin site: operator from the Arabic words, or the quotation marks land in the wrong place. */
export function QueryText({ query }: { query: string }) {
  // Coverage phrases start with a group of sites that says nothing to the reader.
  return query
    .replace(/^\(site:[^)]*\)\s*/, "")
    .split(/(site:\S+)/)
    .map((part, index) =>
      part.trim() ? (
        <bdi key={index} dir={part.startsWith("site:") ? "ltr" : "auto"}>
          {part}
        </bdi>
      ) : null,
    );
}
