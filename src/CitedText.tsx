import { web } from './model'
import type { WebLink } from './personal.mjs'
export function CitedText({ value, links = [] }: { value: string; links?: WebLink[] }) {
  return (
    <>
      {value.split(/(\[W\d+\])/g).map((part, i) => {
        const source = links[Number(/^\[W(\d+)\]$/.exec(part)?.[1]) - 1]
        if (!source || !web(source.url)) return part
        return (
          <a
            className="rv-citation"
            title={source.title}
            href={web(source.url)}
            key={i}
            target="_blank"
            rel="noopener noreferrer"
          >
            {part} {new URL(source.url).hostname.replace(/^www\./, '')}
          </a>
        )
      })}
    </>
  )
}
