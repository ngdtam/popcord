import { DiscordSDK } from '@discord/embedded-app-sdk';
import { exchangeDiscordCode, type TokenExchangeResult } from './api';

export interface DiscordSession {
  sdk: DiscordSDK;
  instanceId: string;
  auth: TokenExchangeResult;
}

export async function signalDiscordReadyIfEmbedded(): Promise<void> {
  const params = new URLSearchParams(window.location.search);
  if (!params.has('frame_id')) return;
  const match = window.location.hostname.match(/^(\d+)\.discordsays\.com$/);
  if (!match) return;
  try {
    const sdk = new DiscordSDK(match[1]);
    await sdk.ready();
  } catch {
    // Best-effort handshake so Discord lifts the loading curtain on SetupRequired.
  }
}

export async function initDiscordActivity(clientId: string): Promise<DiscordSession> {
  const sdk = new DiscordSDK(clientId);

  // Follow Discord SDK init sequence strictly.
  await sdk.ready();

  try {
    await sdk.commands.encourageHardwareAcceleration();
  } catch {
    // Non-fatal on platforms where hardware acceleration prompt is unsupported.
  }

  const { code } = await sdk.commands.authorize({
    client_id: clientId,
    response_type: 'code',
    state: '',
    prompt: 'none',
    scope: ['identify', 'guilds'],
  });

  const auth = await exchangeDiscordCode(code, sdk.instanceId);

  await sdk.commands.authenticate({
    access_token: auth.access_token,
  });

  try {
    const cmds = sdk.commands as unknown as {
      getActivityInstanceConnectedParticipants?: () => Promise<unknown>;
      getInstanceConnectedParticipants?: () => Promise<unknown>;
    };
    if (typeof cmds.getActivityInstanceConnectedParticipants === 'function') {
      await cmds.getActivityInstanceConnectedParticipants();
    } else if (typeof cmds.getInstanceConnectedParticipants === 'function') {
      await cmds.getInstanceConnectedParticipants();
    }
  } catch {
    // Presence is also synced via Popcord's room WebSocket.
  }

  return {
    sdk,
    instanceId: sdk.instanceId,
    auth,
  };
}
