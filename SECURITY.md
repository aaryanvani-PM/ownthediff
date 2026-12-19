# Security

OwnTheDiff's CLI and GitHub Action make **no network calls**, hold **no credentials**,
and run with **zero dependencies**. The Action only uses the token you pass it
to comment on the PR, and reads the diff already in your runner.

If you find a way OwnTheDiff leaks code, answers, or tokens, or executes untrusted
diff content, please open a private security advisory on GitHub
(Security → Report a vulnerability) rather than a public issue.

Note: diffs and answers are treated as untrusted text and escaped in SVG/
markdown output. Reports of escaping bugs are welcome as regular issues too.
