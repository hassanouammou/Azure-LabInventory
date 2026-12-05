# Server deployment

The Ubuntu server runs Node.js 24, Nginx and a dedicated systemd service.

- Application: `/opt/it-lab-resource-management/current` (symlink to a versioned release).
- Persistent SQLite data: `/var/lib/it-lab-resource-management/labinventory.db`.
- Service account: `it-lab`.
- Node listens on `127.0.0.1:3000`; Nginx exposes HTTP on port 80.
- Optional environment overrides: `/etc/it-lab-resource-management.env`.
- The service is enabled at boot and restarts after a failure.

Useful commands after `ssh it-lab-resource-management`:

```sh
sudo systemctl status it-lab-resource-management --no-pager
sudo journalctl -u it-lab-resource-management -n 50 --no-pager
sudo systemctl restart it-lab-resource-management
curl http://127.0.0.1/api/health
```

For updates, copy the source into a new directory under `releases/`, run `npm ci --omit=dev` and `npm test` in that directory, update the `current` symlink, then restart the service. Keep the persistent database outside releases; never replace it during routine updates.

`it-lab-resource-management.service` and `nginx.conf` are the installed configuration templates. Configure a domain and HTTPS when a domain is available. The application currently has no user authentication.
