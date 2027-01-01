import importlib.util
from pathlib import Path
import os
import shutil
import sqlite3
from cryptography.fernet import Fernet, InvalidToken
import pytest


def test_encrypted_migration(tmp_path,monkeypatch):
    directory=tmp_path/'path with spaces'/'backend'
    directory.mkdir(parents=True)
    file=directory/'portable.py'
    shutil.copyfile(Path(__file__).parents[1]/'portable.py',file)
    spec=importlib.util.spec_from_file_location('portable_test',file)
    module=importlib.util.module_from_spec(spec)
    monkeypatch.chdir(directory)
    monkeypatch.setattr(os,'environ',os.environ.copy())
    spec.loader.exec_module(module)
    source_key=Fernet.generate_key()
    module.key.write_bytes(source_key)
    with sqlite3.connect(module.db) as conn:
        conn.execute('create table cameras(id integer, encrypted_credentials text)')
        conn.execute('insert into cameras values (1,?)',(Fernet(source_key).encrypt(b"secret").decode(),))
    conn.close()
    backup=tmp_path/'migration.cvb'
    monkeypatch.setattr(module.getpass,'getpass',lambda _: 'test password only')
    module.archive(backup)
    assert source_key not in backup.read_bytes()
    module.db.unlink()
    module.key.unlink()
    with monkeypatch.context() as m:
        m.setattr(module.getpass,'getpass',lambda _: 'incorrect')
        with pytest.raises(InvalidToken):
            module.restore(backup)
    assert not module.db.exists()
    module.restore(backup)
    with sqlite3.connect(module.db) as conn:
        token=conn.execute('select encrypted_credentials from cameras').fetchone()[0]
    conn.close()
    assert module.key.read_bytes()!=source_key
    assert Fernet(module.key.read_bytes()).decrypt(token.encode())==b'secret'
