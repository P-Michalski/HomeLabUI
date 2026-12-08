# Releases

HomeLabUI is released with version numbers in the [semantic versioning](https://semver.org) form `MAJOR.MINOR.PATCH`:

- **PATCH** (1.2.**3**): fixes only, nothing to do when updating.
- **MINOR** (1.**3**.0): new features. Updating needs no manual steps; database changes run by themselves (Flyway).
- **MAJOR** (**2**.0.0): something users must do by hand when updating, such as a changed setting in `.env`. The release notes say what.
- **Pre-releases** such as `1.3.0-rc.1` are for testing. The installer and the update notice ignore them.

## Making a release

1. Merge what goes into the release to `main` and check that the **CI** workflow (`.github/workflows/ci.yml`) is green on `main`. It runs on every pull request too: agent, backend and frontend tests and the whole Docker stack.
2. Label the merged pull requests (`feature`, `integration`, `bug`, `security`, `documentation`). The release notes group them by label (`.github/release.yml`).
3. Tag the commit and push the tag:

   ```bash
   git switch main && git pull
   git tag -a v1.3.0 -m "HomeLabUI 1.3.0"
   git push origin v1.3.0
   ```

4. Two workflows start from the tag:
   - **Release** (`.github/workflows/release.yml`):
     - It runs the agent, backend and frontend tests. The backend tests run against a real PostgreSQL, so the test that starts the whole application runs too.
     - It then creates the GitHub release with notes from the merged pull requests. The attached files are the agent programs (amd64 and arm64), `install.sh`, `proxmox-lxc.sh`, `compose.yaml`, `homelabui.env.example` and `SHA256SUMS`.
   - **Images** (`.github/workflows/images.yml`): it builds `ghcr.io/p-michalski/homelabui-backend` and `-web` for amd64 and arm64 as `1.3.0`, `1.3`, `1` and `latest` (a pre-release gets only its own tag), with the version built into the app and the agent, a provenance attestation and an SBOM. Every push to `main` builds `edge` instead.
5. Edit the release on GitHub if needed, for example to add steps for a major version.

A release cannot be "moved": to fix a broken one, release the next patch version.

## What users see

- **Installer.** `install.sh` installs the newest release when no `HOMELABUI_REF` is given. Before the first release it uses `main` and the `edge` images.
- **Pinned version.** `HOMELABUI_VERSION` in `.env` pins the images to that version (`edge`, `latest`, `1.2.3` or `1.2`). Running the installer again moves it to the newest release.
- **Version in the app.** The app shows its version at the bottom of the side menu.
- **Update notice.** Twice a day the backend reads the newest release from the GitHub API (`homelab.releases.repository`; empty turns this off). Administrators then see a notice with a link to the release notes when a newer version is out. Development builds (`dev`, or a commit) show their build but no notice.
- **Agents.** An agent built for the release has its version, so the Agents page offers the update after HomeLabUI is updated.

While the repository is private, the GitHub API answers no release to the app or the installer. The notice and the "newest release" choice start working once the repository is public.
