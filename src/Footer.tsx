import type { Credit, Effect } from './effects';

// 사이트 맨 아래: 효과들이 바탕으로 삼은 원본의 링크 (회색 작은 글씨, 가운데 정렬)
export function Footer({ effects }: { effects: Effect[] }) {
  const seen = new Set<string>();
  const credits: Credit[] = [];
  for (const e of effects)
    for (const c of e.sources)
      if (!seen.has(c.url)) {
        seen.add(c.url);
        credits.push(c);
      }
  return (
    <footer className="site-footer">
      {credits.length > 0 && (
        <div>
          원본:{' '}
          {credits.map((c, i) => (
            <span key={c.url}>
              {i > 0 && ' · '}
              <a href={c.url} target="_blank" rel="noreferrer">
                {c.title}
              </a>
              {(c.author || c.license) && ` (${[c.author, c.license].filter(Boolean).join(', ')})`}
            </span>
          ))}
        </div>
      )}
    </footer>
  );
}
