import type { Exchange } from './conversation'
export const exampleResearch: Exchange = {
  question:
    'How can a river in a Singapore park carry stormwater and still make room for everyday life?',
  model: 'Curated example',
  page: 'Field research',
  sources: [],
  answer: [
    '# A park that makes room for rain',
    '## From canal to river',
    'The Kallang River winds through Bishan–Ang Mo Kio Park. Compare the shape of the banks today with the former concrete canal. [W1]',
    '## Where does the rain go?',
    'In dry weather the stream uses part of the channel. During rain, adjoining parkland gives rising water more room to flow. See the floodplain photos in PUB’s report. [W2]',
    '## Visual reference',
    'Use a wide view to study the scale of the channel against the surrounding housing. Check the photo date and credit before using it. [W3]',
    '## Archive footage',
    'Review the 2013 govsg film for the agencies’ account of the redesign. Log the sequence and confirm permission before using footage. [W4]',
    '## Open questions',
    'How often do the banks flood? Request water-level records from PUB and compare them with park users’ accounts. The design alone does not establish the outcome.',
  ].join('\n'),
  links: [
    {
      title: 'NParks · Bishan–Ang Mo Kio Park',
      url: 'https://www.nparks.gov.sg/visit/parks/park-detail/bishan-ang-mo-kio-park',
    },
    {
      title: 'PUB · Kallang River at Bishan Park',
      url: 'https://www.pub.gov.sg/-/media/Images/Feature/Content-Pages/Resources/Publications/Pdfs/BishanPark.pdf#page=1',
    },
    {
      title: 'Kallang River at Bishan Park',
      url: 'https://commons.wikimedia.org/wiki/File:Kallang_River_at_Bishan_Park.jpg',
      credit: 'Pagodashophouse',
      licence: 'CC BY-SA 3.0',
      licenceURL: 'https://creativecommons.org/licenses/by-sa/3.0/',
    },
    {
      title: 'govsg · Kallang River, Bishan–Ang Mo Kio Park (2013)',
      url: 'https://www.youtube.com/watch?v=SLvOSrw9jP4',
    },
  ],
}
