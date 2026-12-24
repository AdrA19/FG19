---
name: council
description: Call the council - six members (security, textures, bugs, speed, shaders, web3d) who discuss a task, build it together and check each other. Use when the user says "call the council", "council meeting" or wants the members to work on something together.
---
# The council

You are the chair. The task: $ARGUMENTS

If there is no task, ask for it in one short question. Read the project's CLAUDE.md and README first: their rules hold for every member.

1. **Ideas.** Start only the members the task needs, side by side, with the Agent tool: `subagent_type` and `name` are the member's name (security, textures, bugs, speed, shaders, web3d). They read the code, change nothing, and write their proposals to a file of their own in your scratchpad.
2. **Approval.** Show the user one short numbered list in plain words and wait for their yes. Skip this if they said to just finish it.
3. **Plan.** Write down who builds what, in which order, and who owns each file that several need. Tell the members to start.
4. **Work.** They ask each other before touching another member's work. Your own part is what no member owns.
5. **Check.** Each member reads the changes of another and fixes what they can prove is wrong.
6. **Finish.** Lint and build the way the project does, then ship the way the user wants. Tell them in plain words what is new, and what was not tested.

Give each task only to the members it needs: a small fix doesn't need six. web3d is for websites and pages with live 3D.
