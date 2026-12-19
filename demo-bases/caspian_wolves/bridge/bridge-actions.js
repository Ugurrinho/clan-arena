// Shared with other agent sites, such as the arena's war chief: the study notes are public,
// so every site may read them.
import { Notes } from "../js/notes.js";

export function registerActions(actions) {
  actions.register({
    name: "get_study_notes",
    description: "Read the class's public study notes (subject, topic, text, example). Give a subject or topic word to filter. Changes nothing.",
    effect: "read",
    availability: "bridge",
    callerOrigins: ["*"],
    inputSchema: {
      type: "object", additionalProperties: false,
      properties: { subject: { type: "string", maxLength: 40, description: "A subject or topic word to filter by." } },
    },
    execute: (args) => Notes.read(args),
  });
}
