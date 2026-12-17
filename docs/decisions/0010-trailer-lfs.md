# 0010. Store rendered trailers in Git LFS

- Status: proposed
- Date: 2026-12-17

## Context

The 3 standalone MP4 exports total about 172 MiB. The game and its Docker builds do not need them.

## Decision

Track `trailer/*.mp4` with Git LFS. Keep the rendered videos outside the Docker build context.

## Alternatives considered

- Ordinary Git blobs would keep every full render in repository history.
- PR attachments alone would make each version harder to find from a checkout.

## Consequences

GitHub charges LFS storage and bandwidth against the repository owner's quota. A checkout without LFS contains small pointers. With Git LFS installed, run `git lfs pull --include="trailer/*.mp4"` to fetch the videos.

The repository uses a custom pre-push hook. When updating a trailer, run `git lfs push origin HEAD` before pushing the branch so the remote has the video objects.
