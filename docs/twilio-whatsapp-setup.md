# ZODO Twilio WhatsApp setup

The application supports two distinct WhatsApp workflows:

1. Signup OTP through Twilio Verify using `channel=whatsapp`.
2. Booked-demo confirmations and reminders through approved Twilio Content templates.

Both workflows are disabled until the Twilio WhatsApp sender is approved. SMS and email continue to work while WhatsApp is disabled.

## Sender and Messaging Service

- Complete Twilio WhatsApp Self Sign-up for ZODO's own customers.
- Use a WhatsApp Number sender. An Alpha Sender is for SMS and is not a WhatsApp sender.
- Use the approved WhatsApp display name `ZODO` if Meta accepts it.
- Create a Messaging Service named `ZODO WhatsApp` and add the approved WhatsApp sender to its sender pool.
- Configure the incoming-message webhook as:
  `https://api.zodo.ca/api/v1/public/twilio/whatsapp/inbound`
- Configure the delivery-status callback as:
  `https://api.zodo.ca/api/v1/public/twilio/whatsapp/status`

The backend validates both webhook routes with `X-Twilio-Signature` before accepting updates.

## Verify channel

In the ZODO Verify Service, enable the WhatsApp channel and select the Messaging Service containing the approved WhatsApp sender. The account owner must complete Twilio's Friendly Name attestation in the Console.

Keep `TWILIO_VERIFY_WHATSAPP_ENABLED=false` until the channel is fully configured and tested.

## Approved Content templates

Create these templates in Twilio Content Template Builder with the Utility category. Use the sample values shown during template submission.

### `zodo_demo_confirmation`

```text
Hi {{1}}, your {{2}} demo is booked for {{3}}. Meeting details were sent to your email. Reply STOP to opt out.
```

Sample values: `Avery`, `Roofing CRM`, `Sep 8, 9:30 a.m. EDT`.

### `zodo_demo_reminder_24h`

```text
Hi {{1}}, this is a reminder that your {{2}} demo is scheduled for {{3}}. Meeting details are in your email. Reply STOP to opt out.
```

Sample values: `Avery`, `Roofing CRM`, `Sep 8, 9:30 a.m. EDT`.

### `zodo_demo_reminder_1h`

```text
Hi {{1}}, your {{2}} demo starts at {{3}}. Open the meeting details from your confirmation email. Reply STOP to opt out.
```

Sample values: `Avery`, `Roofing CRM`, `Sep 8, 9:30 a.m. EDT`.

The application sends these templates by Content SID only. It intentionally has no free-form fallback for business-initiated WhatsApp messages.

## Production secrets

Set these GitHub Actions secrets after sender and template approval:

```text
TWILIO_WHATSAPP_MESSAGING_SERVICE_SID=MG...
TWILIO_WHATSAPP_DEMO_CONFIRMATION_CONTENT_SID=HX...
TWILIO_WHATSAPP_DEMO_REMINDER_24H_CONTENT_SID=HX...
TWILIO_WHATSAPP_DEMO_REMINDER_1H_CONTENT_SID=HX...
DEMO_WHATSAPP_ENABLED=true
VITE_SIGNUP_WHATSAPP_ENABLED=true
```

The deployment workflow sets the two callback URLs. It uses `VITE_SIGNUP_WHATSAPP_ENABLED` for both the signup UI and the backend Verify-channel gate.

## Activation check

Before enabling the flags:

1. Confirm the sender shows approved and online in Twilio.
2. Confirm all three Content templates show approved for WhatsApp.
3. Confirm the Messaging Service contains the approved sender.
4. Confirm the Verify WhatsApp channel uses that Messaging Service.
5. Send one authorized test OTP and one authorized test booking confirmation.
6. Verify delivered status reaches the signed callback.
7. Reply `STOP`, verify the request is opted out, then reply `START` and verify it is restored.
