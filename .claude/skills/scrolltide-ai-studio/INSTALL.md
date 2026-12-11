# Installed from the scrolltide marketplace

The two commands

```
/plugin marketplace add scrolltide/ai-studio-skill
/plugin install ai-studio@scrolltide
```

need the Claude Code CLI. Arena's agent has no `claude` binary or `~/.claude`
in this sandbox, so the plugin was installed by hand — the same fallback the
upstream README documents ("Claude Code, by hand") — by copying
`skills/scrolltide-ai-studio` out of
[scrolltide/ai-studio-skill](https://github.com/scrolltide/ai-studio-skill) at
`main` into `.claude/skills/`.

Re-sync after an upstream change:

```
curl -sL https://codeload.github.com/scrolltide/ai-studio-skill/tar.gz/refs/heads/main \
  | tar -xz --strip-components=1 --wildcards -C .claude/skills '*/skills/scrolltide-ai-studio/*'
```

`SKILL.md` and the rest of this folder are upstream and unmodified. The skill is
MIT-licensed; its licence text is at the upstream repo.
