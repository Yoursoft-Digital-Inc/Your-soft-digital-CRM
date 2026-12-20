# VPS access for the deploy workflow

`.github/workflows/deploy.yml` connects to the VPS with an SSH key and runs
its few privileged steps through passwordless `sudo` limited to exact
commands. No password is stored in GitHub or sent to the server.

## 1. Deploy key (GitHub secret `VPS_SSH_KEY`)

On a trusted machine:

```sh
ssh-keygen -t ed25519 -C "github-deploy@zodo" -f zodo_deploy_key -N ""
```

- Add `zodo_deploy_key.pub` to `~deploy/.ssh/authorized_keys` on the VPS
  (the user in the `VPS_USER` secret). Restrict it if you like:
  `from="<GitHub runner ranges or a bastion>",no-agent-forwarding,no-port-forwarding,no-X11-forwarding ssh-ed25519 AAAA...`
- Save the private key `zodo_deploy_key` as the repository secret
  `VPS_SSH_KEY`, then delete the local copy.
- The host key stays pinned by `deployment/publish-privacy-known-hosts`
  (`HostKeyAlias=zodo-admin-vps`, `StrictHostKeyChecking=yes`).
- Once the key works, disable password logins for that user
  (`PasswordAuthentication no` in `sshd_config`, or a `Match User` block)
  and delete the `VPS_PASSWORD` secret if no other workflow still needs it.

## 2. Passwordless sudo for the exact deploy commands

The workflow runs only these as root, each with `sudo -n` (fails instead of
prompting):

| Step | Command |
| --- | --- |
| Corporate site root | `/usr/bin/mkdir -p <WWW_ROOT>` |
| Corporate site publish | `/usr/bin/rsync -a --delete --chmod=D755,F644 /var/www/zodo-crm/.release-build.XXXXXX/corporate-site/dist/ <WWW_ROOT>/` |
| Nginx hardening | `/usr/bin/bash /var/www/zodo-crm/deployment/install-nginx-hardening.sh /var/www/zodo-crm` |

`<WWW_ROOT>` is the `root` of the zodo.ca Nginx virtual host (the workflow
reads it from `/etc/nginx/sites-enabled/*`). Replace it below with that
path, e.g. `/var/www/zodo-site`.

Create `/etc/sudoers.d/zodo-deploy` (mode 0440) with `visudo`:

```
# GitHub deploy (deploy.yml): exact commands only, no password
deploy ALL=(root) NOPASSWD: /usr/bin/mkdir -p <WWW_ROOT>, \
  /usr/bin/rsync -a --delete --chmod=D755,F644 /var/www/zodo-crm/.release-build.*/corporate-site/dist/ <WWW_ROOT>/, \
  /usr/bin/bash /var/www/zodo-crm/deployment/install-nginx-hardening.sh /var/www/zodo-crm
```

Use the real deploy user name instead of `deploy`, then check the file:

```sh
sudo visudo -cf /etc/sudoers.d/zodo-deploy
sudo -l -U deploy
```

Notes:

- The `*` only matches the random suffix of the release build directory
  the workflow creates with `mktemp -d /var/www/zodo-crm/.release-build.XXXXXX`.
- `install-nginx-hardening.sh` lives in the app directory, so whoever can
  write `/var/www/zodo-crm/deployment/` can change what runs as root. Keep
  that directory writable only by the deploy user. In practice the deploy
  user stays trusted with root; these rules remove the password from CI and
  stop accidental or unrelated root commands, they do not sandbox the user.
- `deployment/deploy-ssh-key.test.mjs` fails if `sshpass`, `sudo -S` or the
  VPS password come back into `deploy.yml`.

Other workflows (`launch-readiness.yml`, `verify-marketing-headers.yml`,
`group-members-release.yml`, `privacy-release.yml`, `publish-admin-ui.yml`)
still use `VPS_PASSWORD` and should be moved to the same key.
