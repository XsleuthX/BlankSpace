import test from 'node:test'
import assert from 'node:assert/strict'
import { card } from '../src/model'
import { exportCSV } from '../src/csv'

test('CSV includes group and parent independently, ordered event rows, links and bilingual notes', () => {
  const quote = card({ id: 'q', title: 'Owner', kind: 'quote', body: '你好', translation: 'Hello' })
  const group = card({ id: 'g', title: 'Footage', kind: 'group' })
  const tl = card({
    id: 't',
    title: 'Edit',
    kind: 'timeline',
    groupId: 'g',
    parentId: 'q',
    meta: {
      spacing: 'proportional',
      timelineMode: 'media',
      fps: 25,
      events: [
        { id: 'b', when: '00:00:02:10', title: 'B', cardIds: ['q'] },
        { id: 'a', when: '00:00:00:00', title: '=1+1', detail: 'A "word", or two' },
      ],
    },
  })
  const csv = exportCSV([quote, group, tl], [quote, tl])
  assert.equal(csv[0], '\ufeff')
  const lines = csv.slice(1).split('\r\n')
  assert.equal(lines.length, 5)
  assert.match(lines[1], /"你好","Hello"/)
  assert.match(lines[2], /^"t","Owner","timeline","Edit".*"Footage"/)
  assert.match(lines[3], /^"t\/a","Edit","event","'=1\+1","A ""word"", or two"/)
  assert.match(lines[4], /"Footage","","media","00:00:02:10","25","Owner"$/)
})
