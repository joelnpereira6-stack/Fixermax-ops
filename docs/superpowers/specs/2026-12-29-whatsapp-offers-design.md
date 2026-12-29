# WhatsApp offers for leads

**Why:** Fixermax staff need to share offers (poster + message) with leads in every section, from the app.

**Approaches considered**
- A. Tap to send (picked): the app opens each customer's WhatsApp chat with poster and message ready; staff press Send. Free, uses the same Android intent as bill PDFs.
- B. WhatsApp Business API: fully automatic, but paid, needs Meta business verification and approved templates.

**What it does**
- WhatsApp button on every lead card and lead page, all statuses: a saved offer, or a one-off poster and/or message.
- "Send offer" on the leads board: pick an offer, pick a section, filter by place, untick people, then go one by one with progress. People who already got the offer (same number) are left out, so stopping and continuing later just works.
- Saved offers: main admin and managers with Leads create/edit; telecallers use them; only the main admin deletes. `{name}` becomes the customer's name, and drops out when the lead has no real name.
- History per lead (offer, who, when). It records that the chat was opened; the app cannot see whether Send was pressed, so there is a "Not sent" button to undo.
- "Don't message" switch: follows the phone number (all leads with it, and future ones). Offers are refused by the database, a personal message is still possible.
- Phone with both WhatsApp and WhatsApp Business: asks once, remembered on that phone, changeable.
- Website: message only; the poster opens in a new tab to attach by hand.

**Out of scope:** automatic sending, replies, delivery status.
