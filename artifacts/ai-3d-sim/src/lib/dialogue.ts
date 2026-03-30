export type Personality = "curious" | "scared" | "creative" | "default";

type DialogueContext = "spawn" | "near_ai" | "near_structure" | "near_human" | "idle";

const LINES: Record<DialogueContext, Record<Personality, string[]>> = {
  spawn: {
    curious:  ["Whoa — where ARE we?", "Is this... real?", "Something built all this?", "I have to look around!"],
    scared:   ["What is this place...", "I don't want to be here.", "Hello? Anyone?", "I need to find a way out."],
    creative: ["These structures... incredible.", "Wait, who designed this?", "The geometry here is amazing.", "I could improve that build..."],
    default:  ["Where am I?", "Did I just teleport?", "Hello? Anyone there?", "This can't be real."],
  },
  near_ai: {
    curious:  ["That thing is BUILDING!", "Is it aware of me?", "Hey! Can you hear me?", "Amazing. It's constructing something."],
    scared:   ["Stay away from it...", "Don't make eye contact.", "It's too close...", "What IS that thing?!"],
    creative: ["I think it's alive.", "It's building a city!", "Beautiful technique...", "Can I help it somehow?"],
    default:  ["Did you build this?", "What are you?", "Is it safe?", "I think that thing is alive."],
  },
  near_structure: {
    curious:  ["It built all this?", "How does it choose colors?", "This is incredible.", "Look at this tower!"],
    scared:   ["This place is weird...", "Who made this?", "I don't like this.", "Can we go back?"],
    creative: ["The color palette — perfect.", "I'd add a window there.", "Architecture from another mind.", "This structure is genius."],
    default:  ["This wasn't here before.", "It's still growing...", "Whoever made this is wild.", "What is going on?"],
  },
  near_human: {
    curious:  ["You see this too?", "Wait, you're real right?", "We were both teleported?", "Let's explore together!"],
    scared:   ["Please, don't leave me.", "Are you okay?", "Stay close.", "I'm scared too."],
    creative: ["We should observe the AI.", "Can you believe this design?", "Watch how it builds.", "Together we can understand it."],
    default:  ["Oh thank god, another person.", "Do you know how to get out?", "What happened to you?", "I'm just as confused as you."],
  },
  idle: {
    curious:  ["I wonder what's over there...", "So much to see here.", "Every block tells a story.", "The world keeps changing."],
    scared:   ["I just want to go home.", "Is it safe to move?", "I can hear it building.", "..."],
    creative: ["The proportions are interesting.", "I'm taking mental notes.", "Form follows function.", "A living architecture."],
    default:  ["This place is strange.", "How long have I been here?", "Is anyone watching us?", "Time moves differently here."],
  },
};

function pick(arr: string[]): string {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function getDialogue(personality: Personality, context: DialogueContext): string {
  return pick(LINES[context][personality] ?? LINES[context].default);
}
