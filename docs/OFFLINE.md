Campus Vision 1.1 — Windows x64

Use the verified Fresh ZIP, not GitHub's Source code download. Extract the entire
CampusVision folder to a writable local directory. Double-click Start-CampusVision.bat.
The target needs a supported Windows x64 desktop with a default browser (Edge),
no Python, Node, internet, or system FFmpeg installation. The camera LAN must be reachable.
Keep the PC and its local account restricted to authorized operators. This is a
loopback-only edition, not an authenticated multi-user LAN server.

For an IP camera, enter the address and credentials and test the stream. Enable
RTSP in the camera. Prefer H.264. Check the main and sub paths in Advanced Setup.
The preview expires after two minutes. Port 8080 is the application, not ONVIF.

For an optional USB webcam, close other camera programs and allow Windows camera
access for desktop applications. Run Start-Webcam.bat only when you intend to
share the webcam locally. Keep its console open. Ctrl+C stops publication.
Default DirectShow device: HP TrueVision HD Camera. Set CV_WEBCAM for another
exact name. Use 127.0.0.1, RTSP 8554, both paths /webcam, no credentials.
A dummy entry by itself never starts capture.

Stop-CampusVision.bat requests shutdown. Verify-Installation.bat tests the engines
and a synthetic stream. Keep TCP 8554, 8888, 8889, 9997 and UDP 8189 available.
If a crash left temporary/port and no instance is running, reboot and remove that
stale port file. Use Backup-Configuration.bat and store the encrypted .cvb file
and passphrase separately. Restore requires a safety backup passphrase too.

Build machine only: use Windows x64, Python 3.12, Node 22 with npm and internet
on first build. Run Build-Offline-Package.bat. The .build-cache folder holds
hash-checked MediaMTX 1.12.3 and FFmpeg 7.1.1 archives. Keep offline-packages
private, especially migration packages. Migration exports the database in the
build directory, not a different installation. For a separate installation,
use backup and restore instead. Retain the original installation until verified.

Updates: extract an Update ZIP BESIDE the old installation, not over it.
Stop your webcam and the old application, then launch Apply-Update.bat from
the NEW folder and supply the old directory. It keeps the old copy as the
rollback point and verifies the new copy. Recreate shortcuts after cutover.
For legacy versions, use the old stop script first. Never start both at once.
