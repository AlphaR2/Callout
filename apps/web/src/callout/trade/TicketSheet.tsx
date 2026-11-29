'use client';
import { Sheet } from '../ui/Sheet';
import { OrderTicket } from './OrderTicket';

/**
 * The ticket sheet (`#shTicket`): the order ticket on the phone, and on every layout the "say why" recorder and the
 * edit of an open position. Open it with `openTicket(...)` from core/ticket. On wide layouts a new order does not
 * use this sheet: it goes to the inline ticket in the Trade side panel.
 * Prototype: the `#shTicket` element that `renderTicket()` filled. Events: ui (through `Sheet`), ticket (through `OrderTicket`).
 */
export function TicketSheet() {
  return <Sheet id="shTicket"><OrderTicket /></Sheet>;
}
