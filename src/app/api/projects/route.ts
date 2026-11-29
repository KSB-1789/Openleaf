import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { ensureOpenleafSchema, getDb } from '@/lib/db';

export const runtime = 'nodejs';

const DEFAULT_PROJECT_ID = 'workspace';
const MAX_PROJECT_BYTES = 2_000_000;

type ProjectPayload = {
  projectId?: string;
  projectName?: string;
  files?: Record<string, string>;
  activeFile?: string;
};

async function ensureUser(request: NextRequest) {
  const user = await getCurrentUser(request);
  if (!user) return null;
  await ensureOpenleafSchema();
  await getDb().query(
    `INSERT INTO openleaf_users (open_id, display_name, email)
     VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE display_name = VALUES(display_name), email = VALUES(email)`,
    [user.openId, user.name, user.email]
  );
  return user;
}

export async function GET(request: NextRequest) {
  try {
    const user = await ensureUser(request);
    if (!user) return NextResponse.json({ user: null, project: null });
    const [rows] = await getDb().query(
      `SELECT project_id AS projectId, project_name AS projectName, files_json AS filesJson,
              active_file AS activeFile, updated_at AS updatedAt
       FROM openleaf_projects WHERE open_id = ? ORDER BY updated_at DESC`,
      [user.openId]
    );
    const projects = (rows as Array<Record<string, string>>).map((row) => ({
      projectId: row.projectId,
      projectName: row.projectName,
      files: JSON.parse(row.filesJson) as Record<string, string>,
      activeFile: row.activeFile,
      updatedAt: row.updatedAt,
    }));
    return NextResponse.json({ user, projects });
  } catch (error) {
    console.error('Openleaf project load failed', error);
    return NextResponse.json({ error: 'Could not load your synced projects.' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await ensureUser(request);
    if (!user) return NextResponse.json({ error: 'Sign in to sync projects.' }, { status: 401 });
    const payload = (await request.json()) as ProjectPayload;
    const projectId = (payload.projectId || DEFAULT_PROJECT_ID).trim().slice(0, 191);
    const projectName = (payload.projectName || 'untitled-project').trim().slice(0, 255) || 'untitled-project';
    const files = payload.files && typeof payload.files === 'object' ? payload.files : {};
    const activeFile = (payload.activeFile || 'main.tex').slice(0, 512);
    const filesJson = JSON.stringify(files);
    if (Buffer.byteLength(filesJson, 'utf8') > MAX_PROJECT_BYTES) {
      return NextResponse.json({ error: 'This project is too large to sync in one snapshot.' }, { status: 413 });
    }
    await getDb().query(
      `INSERT INTO openleaf_projects (project_id, open_id, project_name, files_json, active_file)
       VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE open_id = VALUES(open_id), project_name = VALUES(project_name),
         files_json = VALUES(files_json), active_file = VALUES(active_file), updated_at = CURRENT_TIMESTAMP`,
      [projectId, user.openId, projectName, filesJson, activeFile]
    );
    return NextResponse.json({ ok: true, projectId, updatedAt: new Date().toISOString() });
  } catch (error) {
    console.error('Openleaf project save failed', error);
    return NextResponse.json({ error: 'Could not sync this project right now.' }, { status: 500 });
  }
}
