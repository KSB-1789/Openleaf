import { NextResponse } from 'next/server';
import { executeOpenleafAction, type OpenleafActionPayload } from '@/lib/local-ai';
import {
  UPLOAD_TOO_LARGE_MESSAGE,
  VERCEL_BODY_LIMIT_BYTES,
  contentLengthTooLarge,
} from '@/lib/upload-limit';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(request: Request) {
  if (contentLengthTooLarge(request)) {
    return NextResponse.json({ error: UPLOAD_TOO_LARGE_MESSAGE }, { status: 413 });
  }

  let raw = '';
  try {
    raw = await request.text();
  } catch {
    return NextResponse.json({ error: UPLOAD_TOO_LARGE_MESSAGE }, { status: 413 });
  }
  if (raw.length > VERCEL_BODY_LIMIT_BYTES) {
    return NextResponse.json({ error: UPLOAD_TOO_LARGE_MESSAGE }, { status: 413 });
  }

  try {
    const body = JSON.parse(raw) as Partial<OpenleafActionPayload> & { action?: string };
    if (!body || typeof body.action !== 'string') {
      return NextResponse.json(
        { error: 'Invalid request body: missing "action" field.' },
        { status: 400 }
      );
    }

    const output = await executeOpenleafAction(body as OpenleafActionPayload);
    return NextResponse.json(output);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to execute Openleaf Local Engine action.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
