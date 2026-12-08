import type { QuestionTopic } from '@/lib/questions.schema';
import type { Question, QuestionCategory } from '@/types/exam';

/**
 * Study areas group questions the way a learner thinks about them. Road rules use the
 * question's topic; the 70-odd sign questions are split by kind of sign, because
 * "Road signs: 70%" tells nobody what to study.
 */
export type SignArea =
  | 'sign-basics'
  | 'regulatory-signs'
  | 'warning-signs'
  | 'work-zone-signs'
  | 'school-signs'
  | 'railway-signs';
export type StudyArea = Exclude<QuestionTopic, 'road-signs'> | SignArea;

interface AreaInfo {
  label: string;
  category: QuestionCategory;
  /** Short, true memory aids drawn from the handbook facts the questions test. */
  tips: string[];
}

export const AREAS: Record<StudyArea, AreaInfo> = {
  'licence-conditions': {
    label: 'Licence and test rules',
    category: 'rules',
    tips: [
      'The test: 2 parts, 20 questions each. You need 16 right on each part, with 30 minutes per part.',
      'Learners keep a zero blood alcohol level. Zero, every time.',
      'You can apply at 16. Under 18 needs a parent or guardian’s consent.',
    ],
  },
  'traffic-signals': {
    label: 'Traffic lights',
    category: 'rules',
    tips: [
      'Flashing red works like a stop sign. Flashing yellow means slow down and go with care.',
      'Yellow means stop if you safely can. It is not a signal to speed up.',
      'Lights not working? Treat the intersection as an all-way stop.',
    ],
  },
  'right-of-way': {
    label: 'Right of way',
    category: 'rules',
    tips: [
      'Arrive at the same time at an uncontrolled intersection? Yield to the driver on your right.',
      'Turning left on green: wait for oncoming traffic and people crossing.',
      'Leaving a driveway or parking lot: stop and yield to everyone.',
      'Whoever is already in the intersection goes first.',
    ],
  },
  intersections: {
    label: 'Intersections',
    category: 'rules',
    tips: [
      'Waiting to turn left: keep your wheels straight, so a bump from behind can’t push you into oncoming traffic.',
      'Never change lanes in the middle of an intersection.',
      'Four-way stop: stop completely, then go in turn.',
    ],
  },
  'pedestrians-cyclists': {
    label: 'Pedestrians and cyclists',
    category: 'rules',
    tips: [
      'People in a crosswalk always get to finish crossing, even if the light changes.',
      'A crossing guard’s stop paddle means stop.',
      'Pass cyclists only with plenty of space.',
    ],
  },
  'sharing-road': {
    label: 'Sharing the road',
    category: 'rules',
    tips: [
      'If you can’t see a truck driver’s mirrors, they can’t see you.',
      'Transit bus signalling to pull out where the limit is 60 km/h or less: let it in if it’s safe.',
      'Slow farm equipment: pass only where it’s legal and safe.',
    ],
  },
  'emergency-vehicles': {
    label: 'Emergency vehicles',
    category: 'rules',
    tips: [
      'Lights and siren: move to the right edge and stop.',
      'Remember 150: never follow a fire truck on a call, or stop near an emergency scene, closer than 150 metres.',
    ],
  },
  'speed-limits': {
    label: 'Speed limits',
    category: 'rules',
    tips: [
      'School zone with children present: a 50 zone drops to 30. Anything faster drops to 50.',
      'A posted limit is the most you may drive in ideal conditions. Bad weather means slower.',
    ],
  },
  'following-distance': {
    label: 'Following distance',
    category: 'rules',
    tips: [
      'Count “one-thousand-one, one-thousand-two” after the car ahead passes a marker. At least 2 seconds.',
      'Rain, snow, darkness, heavy traffic or a big truck ahead: leave more room.',
    ],
  },
  parking: {
    label: 'Parking',
    category: 'rules',
    tips: [
      'Never park in front of a fire hydrant.',
      'Facing downhill, turn your wheels toward the curb.',
      'Check for cars and cyclists before opening your door.',
    ],
  },
  passing: {
    label: 'Passing',
    category: 'rules',
    tips: [
      'Can’t see far enough ahead? Don’t pass.',
      'Before passing: signal, mirrors, blind spot, then go.',
      'Never pass a car that has stopped at a crosswalk.',
    ],
  },
  'highway-driving': {
    label: 'Highway driving',
    category: 'rules',
    tips: [
      'Use the acceleration lane to reach traffic speed, signal, then merge.',
      'Missed your exit? Carry on to the next one.',
      'Don’t ride alongside other cars: you sit in their blind spot and lose your escape space.',
    ],
  },
  'pavement-markings': {
    label: 'Pavement markings',
    category: 'signs',
    tips: [
      'Yellow lines separate traffic going opposite ways. White lines separate traffic going the same way.',
      'Broken line on your side: you may pass when safe. Solid line on your side: don’t.',
      'On a divided highway the solid yellow edge line belongs on your left. On your right means wrong way.',
      'The centre two-way left-turn lane is only for turning left, never for passing.',
    ],
  },
  'vehicle-safety': {
    label: 'Vehicle safety',
    category: 'rules',
    tips: [
      'Before you drive: mirrors, seat, lights, tires, and everyone buckled up.',
      'If your brakes fail: pump the pedal, then ease on the parking brake.',
    ],
  },
  'weather-conditions': {
    label: 'Weather',
    category: 'rules',
    tips: [
      'Bridges and overpasses freeze first.',
      'When you can see less, slow down and leave more room. That comes first.',
      'Hydroplaning is your tires riding on water instead of the road.',
    ],
  },
  'night-driving': {
    label: 'Night driving',
    category: 'rules',
    tips: [
      'Dim your high beams when a car comes toward you.',
      'Drive so you can stop within the distance your headlights show.',
    ],
  },
  'alcohol-drugs': {
    label: 'Alcohol and drugs',
    category: 'rules',
    tips: [
      'If you have been drinking or using drugs, don’t drive. Plan a sober ride before you go out.',
      'Some prescription and over-the-counter medicines can impair your driving too.',
    ],
  },
  'sign-basics': {
    label: 'Sign shapes and colours',
    category: 'signs',
    tips: [
      'Shape first: red octagon is STOP; an upside-down triangle is YIELD.',
      'Colour tells the job: white is a rule you must obey, yellow warns of what’s ahead, orange means a work zone.',
      'A red circle with a slash means not allowed. A green circle means allowed.',
    ],
  },
  'regulatory-signs': {
    label: 'Rule signs',
    category: 'signs',
    tips: [
      'White rectangles are laws, not advice: speed limits, turns, parking, lanes.',
      'Lane-use arrows show the only moves allowed from that lane.',
      'A posted maximum speed is for ideal conditions.',
    ],
  },
  'warning-signs': {
    label: 'Warning signs',
    category: 'signs',
    tips: [
      'Yellow diamond: something is ahead. Read the picture as “what’s coming”.',
      'Chevrons and checkerboards mark sharp curves: slow down before the turn.',
      'Hazard markers: pass on the side the stripes slope toward.',
    ],
  },
  'work-zone-signs': {
    label: 'Work zone signs',
    category: 'signs',
    tips: [
      'Orange means a work zone: slow down, watch for workers, expect changes.',
      'Flashing arrow board: one arrow means move over that way; two arrows mean either side; a flat bar is caution only.',
      'Traffic control persons with Stop/Slow paddles: slow gradually and obey them.',
    ],
  },
  'school-signs': {
    label: 'School and crosswalk signs',
    category: 'signs',
    tips: [
      'Bright yellow-green signs mean children: school zones, school crosswalks and playgrounds.',
      'A crosswalk sign marks where people cross. Be ready to stop.',
    ],
  },
  'railway-signs': {
    label: 'Railway signs',
    category: 'signs',
    tips: [
      'The yellow railway sign warns that a crossing is coming up.',
      'The white X (crossbuck) is at the tracks. A number under it shows how many tracks you will cross.',
      'Look and listen for trains every time.',
    ],
  },
};

/** Which study area a question belongs to. */
export function getArea(question: Question): StudyArea {
  if (question.topic !== 'road-signs') return question.topic;
  const text = `${question.imageAlt ?? ''} ${question.explanation}`.toLowerCase();
  if (!question.image) return 'sign-basics';
  if (/railway|crossbuck|tracks/.test(text)) return 'railway-signs';
  if (/school|playground|crosswalk/.test(text)) return 'school-signs';
  if (/orange|work-zone|work zone|flashing light|arrow board|traffic control person/.test(text))
    return 'work-zone-signs';
  if (
    /regulatory|lane-use|stop sign with white|yield sign|do-not-enter|route marker|truck route/.test(
      text,
    )
  )
    return 'regulatory-signs';
  if (/warning|chevron|hazard marker|checkerboard/.test(text)) return 'warning-signs';
  return 'regulatory-signs';
}

export function areaLabel(area: StudyArea): string {
  return AREAS[area].label;
}

const STOP_WORDS = new Set(
  'the a an and or of to in on at is are be you your for it its that this with when if as by not do from can'.split(
    ' ',
  ),
);

function words(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9 ]/g, ' ')
      .split(/\s+/)
      .filter((word) => word.length > 2 && !STOP_WORDS.has(word)),
  );
}

/** The area tip that best matches a question, to show beside its explanation. */
export function tipFor(question: Question): string {
  const tips = AREAS[getArea(question)].tips;
  const questionWords = words(
    `${question.text} ${question.explanation} ${question.imageAlt ?? ''} ${
      question.options.find((option) => option.id === question.correctId)?.text ?? ''
    }`,
  );
  let best = tips[0]!;
  let bestScore = -1;
  for (const tip of tips) {
    let score = 0;
    for (const word of words(tip)) if (questionWords.has(word)) score += 1;
    if (score > bestScore) {
      best = tip;
      bestScore = score;
    }
  }
  return best;
}

export const AREA_ORDER = Object.keys(AREAS) as StudyArea[];
