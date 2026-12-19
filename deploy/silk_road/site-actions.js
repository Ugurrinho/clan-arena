// The clan base's one action: read the class's study notes.
import { Notes } from "./js/notes.js";

export function registerActions(actions) {
  actions.register({
    name: "get_study_notes",
    description: "Read the class's study notes (subject, topic, text, example), written by the teacher. Give a subject or topic word to filter, such as Physics or Ohm. Changes nothing.",
    effect: "read",
    inputSchema: {
      type: "object", additionalProperties: false,
      properties: {
        subject: { type: "string", maxLength: 40, description: "A subject or topic word to filter by, if the request names one." },
      },
    },
    execute: (args) => Notes.read(args),
  });
}
