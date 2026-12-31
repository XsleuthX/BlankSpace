import {creativeDefaults} from './creative'
import { type Card, type Kind, fresh, uid, card, type Board } from './model'

// One fictional feature, with a local example of every editable card type.
export function newsroom(): Board {
  const b = fresh('Night shift · Newsroom demo')
  const add = (kind: Kind, title: string, x: number, y: number, extra: Partial<Card> = {}) => {
    const c = card({ kind, title, x, y, w: 322, h: 222, ...extra })
    b.cards.push(c)
    return c
  }
  const link = (a: Card, z: Card, label = '') => b.edges.push({ id: uid(), from: a.id, to: z.id, label })
  const frame = add('group', 'Opening sequence', 0, 0, {
    w: 1092,
    h: 354,
    color: '#7257da',
    meta: { frame: true },
    body: 'Move the three sources together or drag this frame over another card.',
  })
  const take = add('video', 'Platform · Camera 02', 24, 63, {
    groupId: frame.id,
    w: 340,
    h: 267,
    mediaType: 'video',
    assetId: 'studioVideo',
    body: 'Illustrated test footage with a moving train.',
    meta: {
      duration: 8,
      posterId: 'studioPoster',
      frameRate: 25,
      width: 480,
      height: 270,
      credit: 'BlankSpace demo',
    },
  })
  const snippet = add('clip', 'Departure · 3 s', 379, 63, {
    groupId: frame.id,
    w: 340,
    h: 267,
    mediaType: 'video',
    assetId: 'studioVideo',
    start: 1,
    end: 4,
    body: 'Trim to the moment the train leaves.',
    meta: { posterId: 'studioPoster', sourceId: take.id, duration: 8, assetName: take.title },
  })
  const sound = add('audio', 'Room tone · Test signal', 734, 63, {
    groupId: frame.id,
    w: 334,
    h: 267,
    mediaType: 'audio',
    assetId: 'studioAudio',
    body: 'Synthetic noise for checking playback levels. No interview audio.',
    meta: { duration: 8, sampleRate: 24000 },
  })
  add('timeline', 'First eight seconds', 0, 389, {
    w: 1092,
    h: 240,
    meta: {
      timelineMode: 'media',
      fps: 25,
      spacing: 'free',
      events: [take, snippet, sound].map((node, i) => ({
        id: uid(),
        when: ['00:00:00:00', '00:00:01:00', '00:00:05:00'][i],
        title: ['Platform', 'Departure', 'Room tone'][i],
        offset: [0.06, 0.39, 0.82][i],
        detail: node.body,
        cardIds: [node.id],
        url: '',
        color: ['#259380', '#7752e7', '#c67320'][i],
      })),
    },
  })
  add('note', 'The night shift', 1130, 0, {
    h: 175,
    color: '#fff3bb',
    body: '**Working angle**\nWhat changes after the last train?\n\nAll interviews and records here are fictional.',
  })
  add('task', 'Before the edit', 1130, 206, {
    h: 195,
    body: '[x] Review platform footage\n[ ] Confirm closing time\n[ ] Check release forms',
    meta: { priority: 'High', assignee: 'Producer' },
  })
  add('question', 'Follow-up interview', 1130, 432, {
    h: 197,
    body: 'Who was the first customer after midnight?',
    meta: { questionStatus: 'Researching', assignee: 'Reporter' },
  })
  const quote = add('quote', 'Shop owner', 0, 682, {
    body: '末班车一走，店里就忙起来了。',
    translation: 'Once the last train leaves, our rush begins.',
    speaker: 'Shop owner',
    start: 14.4,
    end: 19.2,
    meta: { assetName: 'Fictional interview' },
  })
  const claim = add('claim', 'The late rush', 376, 682, {
    body: 'The shop is busiest just after the last train.',
    meta: {
      verification: 'Checking',
      verificationNotes: 'One account. Compare till receipts before reporting this.',
    },
  })
  const doc = add('pdf', 'Field log', 753, 682, {
    assetId: 'studioPDF',
    mediaType: 'pdf',
    body: 'Camera notes and the follow-up check for the producer.',
    meta: { page: 1, creator: 'Field producer' },
  })
  add('source', 'Source to replace', 1130, 682, {
    body: 'Replace this example URL with a station timetable. Record the date and save the relevant lines.',
    url: 'https://example.org/',
    meta: { publication: 'Example Domain' },
  })
  const scene = add('scene', 'Scene 01 · Last train', 0, 965, {
    w: 595,
    h: 246,
    body: 'The station empties. The kitchen fills.',
    meta: { duration: 5, location: 'Station platform', timeOfDay: 'Night' },
  })
  const shot = add('shot', 'Wide · Platform', 376, 965, {
    mediaType: 'image',
    assetId: 'train',
    parentId: scene.id,
    meta: { shotSize: 'Wide', cameraMove: 'Static', duration: 5 },
    body: 'Train exits to the right.',
  })
  add('image', 'Steam and amber light', 753, 965, {
    mediaType: 'image',
    assetId: 'cook',
    meta: { credit: 'AI-generated reference', rights: 'To check' },
    body: 'Warm kitchen lights contrast with the station.',
  })
  add('reference', 'Location scout notes', 1130, 965, {
    body: 'Confirm access and last train time before filming.',
    meta: { creator: 'Field team', publication: 'Location notebook', page: 3 },
  })
  add('story', 'Opening voiceover', 0, 1245, {
    w: 709,
    h: 175,
    body: 'As the last train pulls away, one corner of the neighbourhood is only just waking up.',
    translation: '末班车缓缓驶离，街角的小店才刚刚苏醒。',
    meta: { storyRole: 'Voiceover' },
  })
  const palette=add('palette','Palette',0,2050,{...creativeDefaults('palette'),title:'Night shift'})
  const data=add('data','Sample orders',440,2050,{...creativeDefaults('data'),body:'Time,Orders\n21:00,18\n22:00,36\n23:00,42'})
  const plot=add('chart','Orders by hour',920,2050,{...creativeDefaults('chart'),title:'Orders by hour'})
  link(palette,plot);link(data,plot)
  link(quote, claim, 'Supports')
  link(doc, claim, 'Check')
  link(scene, shot)
  return b
}
