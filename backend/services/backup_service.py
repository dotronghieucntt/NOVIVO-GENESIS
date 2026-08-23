import os
import zipfile
from datetime import datetime
from pathlib import Path
from urllib.parse import urlparse

from config import settings

BACKUP_DIR = Path('./backups').resolve()


def _get_db_path() -> Path:
    parsed = urlparse(settings.DATABASE_URL)
    if parsed.scheme != 'sqlite':
        raise ValueError('Backup only supports SQLite DB for now')

    db_path = parsed.path.lstrip('/')
    if not db_path:
        raise ValueError('Invalid SQLite DATABASE_URL')

    return Path(db_path).resolve()


def _add_path_to_zip(zip_file: zipfile.ZipFile, src_path: Path, arc_root: str) -> None:
    if src_path.is_file():
        zip_file.write(src_path, arcname=os.path.join(arc_root, src_path.name))
    elif src_path.is_dir():
        for root, _, files in os.walk(src_path):
            root_path = Path(root)
            for file_name in files:
                file_path = root_path / file_name
                rel_path = file_path.relative_to(src_path)
                zip_file.write(file_path, arcname=os.path.join(arc_root, str(rel_path)))


def create_backup() -> dict:
    BACKUP_DIR.mkdir(parents=True, exist_ok=True)
    timestamp = datetime.now().strftime('%Y%m%d-%H%M%S')
    backup_name = f'novivo-genesis-backup-{timestamp}.zip'
    backup_path = BACKUP_DIR / backup_name
    # Write to a temp file first and atomically rename into place — if the process
    # dies mid-write (disk full, crash), the final backup filename never ends up
    # holding a half-written/corrupt zip.
    tmp_path = backup_path.with_name(backup_path.name + '.tmp')

    db_path = _get_db_path()
    chroma_dir = Path(settings.CHROMA_PERSIST_DIR).resolve()

    try:
        with zipfile.ZipFile(tmp_path, 'w', compression=zipfile.ZIP_DEFLATED) as zf:
            if db_path.exists():
                zf.write(db_path, arcname=db_path.name)
            if chroma_dir.exists() and chroma_dir.is_dir():
                _add_path_to_zip(zf, chroma_dir, 'chroma_data')
        os.replace(tmp_path, backup_path)
    except Exception:
        if tmp_path.exists():
            tmp_path.unlink()
        raise

    return {
        'backup_file': backup_name,
        'path': str(backup_path),
        'size': backup_path.stat().st_size,
        'created_at': datetime.now().isoformat(),
    }


def list_backups() -> list[dict]:
    if not BACKUP_DIR.exists():
        return []
    backups = []
    for path in sorted(BACKUP_DIR.glob('*.zip'), reverse=True):
        stat = path.stat()
        backups.append({
            'file': path.name,
            'size': stat.st_size,
            'created_at': datetime.fromtimestamp(stat.st_mtime).isoformat(),
        })
    return backups


def get_backup_file_path(filename: str) -> str:
    target = (BACKUP_DIR / filename).resolve()
    try:
        # relative_to raises ValueError if target escapes BACKUP_DIR — a plain
        # str.startswith(str(BACKUP_DIR)) check would wrongly accept a sibling like
        # "backups-evil/x" too, since that string also starts with ".../backups".
        target.relative_to(BACKUP_DIR)
    except ValueError:
        raise ValueError('Invalid backup filename')
    if not target.exists():
        raise FileNotFoundError('Backup file not found')
    return str(target)
