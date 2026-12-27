// Lazy loaded with the first PDF. Keep the worker in the offline build as well as Pages.
import { GlobalWorkerOptions, getDocument, TextLayer } from 'pdfjs-dist'
import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?raw'
GlobalWorkerOptions.workerSrc = URL.createObjectURL(new Blob([worker], { type: 'text/javascript' }))
export { getDocument, TextLayer }
