# Release Notes

## Unreleased

### Security / Behavior changes

- **`WHIP_AUTH_KEY` no longer protects `GET /api/v1/reauth`** (OI-17, #480).
  Previously `REAUTH_AUTH_KEY` defaulted to `WHIP_AUTH_KEY` when unset, so
  setting a WHIP/WHEP key for external audio equipment also required that key on
  the access-renewal endpoint. The web app does not send the WHIP key, so it
  could not renew access and failed with `401` ("Failed to reauth after 3
  attempts - 401"). The two keys are now fully independent: `/api/v1/reauth` is
  gated only when `REAUTH_AUTH_KEY` is set explicitly.
  - WHIP and WHEP endpoints are still protected by `WHIP_AUTH_KEY` exactly as
    before; requests without the key are still rejected with `401`.
  - When `REAUTH_AUTH_KEY` is set, `/api/v1/reauth` without that key is still
    rejected with `401`.
  - **Action required for installations outside Liivo that set
    `OSC_ACCESS_TOKEN`:** `/api/v1/reauth` is no longer protected by the WHIP
    key. Protect the call itself (for example at a reverse proxy) or set
    `REAUTH_AUTH_KEY`, otherwise any caller that can reach the server can mint a
    fresh OSC service access token.
  - Note: because the web app does not send `REAUTH_AUTH_KEY`, it cannot renew
    access on its own when that key is set; rely on the fronting auth wall/proxy
    in that case.
