# chat

The Live chat on Callout (opened 28 Nov 2026; the predictions under a show stay parked with Panta). Every room has one: a
hosted show, a listed show or a bout. Real people only.

## What happens

1. **Saying something** (`POST /v1/rooms/:id/chat`): signed in with a handle, while the room runs (draft, doors, live,
   break). The call comments' rules: one line every two seconds, no links, at most 140 characters (his box's limit),
   spaces folded. The line is saved in `room_chat`, then sent to everyone in the room on its live socket as a `chat`
   frame (`actor.broadcast`; contract `live.ts`), so the person who said it sees it come back too.
2. **Opening a chat** (`GET /v1/rooms/:id/chat`): the latest 50 lines, oldest first. People the reader blocks, or who
   block the reader, are left out.

## Files

- `service.ts`: `createChat` (`lines`, `send`).

## Depends on

The rooms (`rooms.get`) and the live hub (`hub.running(room)?.broadcast`), passed in by `app.ts`.

## Settings

None.

## Tests

`chat.test.ts`: the rules, a viewer hearing the lines, blocks.

## Notes

A live frame reaches the whole room: the socket does not know who is watching, so a blocked person's new line still
shows to a viewer until the chat is opened again. Reports and mutes on a line are not built yet.
