# TODO

Estimation/proposal concepts that needs to exist in the schema:

- Work description – you should be able to type in a short descriptive string besides the work type, e.g. "Raise", and it should be saved with the equipment used.
	- Should have a database record that the work item points at for historic data
	- Whenever a new one is saved, all old items should be checked for "which configuration shows up on >50% of items with this work description" and then the template should be updated
	- Choosing an existing work description should automatically populate the equipment configuration from the template
- How to model work items being basic vs premium?
	- How to model which line/work items were selected by the user?
- project_document -> project_status?  Look at project_document concept again

### Building estimates reasonably

- Split line interface: click a "split" button, choose a new item type, have current/new fields for title/description/equipment.
- Need handling for failed/cancelled uploads.  But what?  Maybe just error messages somewhere in the status bar
- Needs to work taking photos landscape (take up less vertical space in general)
- Delete work items
	- We need to be able to delete estimate line items, not just work items.  I think the delete button should probably go on the right side of the card's title bar.
- Delete photos
- Undo deletions
	- 🌟 Delete buttons should be undoable by default.  For the work item delete buttons, rather than the entire item disappearing, I would like it to be replaced with an empty row except for an "Undo delete" button on the right side, visually replacing the delete button.  The undelete/recreate information can be kept in memory, doesn't need to be persisted anywhere.  Work items created below the deleted item can start with a larger sort value than the deleted item, it's not a big deal to create a gap there.  Anything to clarify before implementing?
		- 🌟 We need the ability to auto-save.  I don't really like the current implementation.  It might be easy to put save queue functionality inside of form_saver, but it would probably be better implemented outside in some composable way.  This save queue needs to allow autosaving every N seconds on a timer, or explicit saving.  An autosave should only trigger a new save if there is no save in flight.  An explicit save should always queue up another save, even if there is some kind of save already in flight.  The save queue should work even if there is no setTimeout-based periodic autosave, the timer shouldn't be a requirement.  Don't need to do this in the first version, but I foresee triggering an autosave on every blur or change, or maybe based on some form event - doesn't matter for now except that the autosave function needs to be accessible and not make too many assumptions about when it will be called.  You can ignore/reset the current unstaged changes, I'm not attached to them at all, just leave the todo.md alone.
			- I want the save-on-a-timer functionality to be based in the save queue, or in another composable library, I don't want to reimplement it on every screen.    When form_saver saves, all currently open changes will be saved, right?  If that's true, then I want the save queue's save function to not queue up more than 1 save.  If there's already a save queued, we don't need to queue more than one assuming everything will be saved when the next queued save happens.
		- 🌟 Need to display a status bar at the bottom when appropriate.  Should be a global module that you can send messages to from anywhere.
- For everything in route/app/estimate, I would like the code to be able to import #estimate/line_item_form.svelte.ts rather than having to import ../line_item_form.svelte.ts
- editable_rows is being used outside of list_input, it ought to be moved to somewhere else in client/lib.  Does it do anything besides tracking "is the last row empty or not" and creating new empty rows if necessary?  It should probably be renamed to something

## Notes with Andrew 2026-11-14

- LLM-generated alternate proposals
- Proposal items
	- One tree or group of trees
	- Can have any number of work line items
	- Can have "alternates" – same tree/group, but completely different work, removal vs trim
	- Photos and title are per proposal item, everything else in project line items is work order line items
- Need internal notes and crew notes at the project level
- Chat window should say estimators name
- Equipment should be remembered per work description

### More notes on estimate editing

- Allow editing line/work item discount_rate, discount, discount_description
- Allow editing project-level discount (which disables line-item level discount)
- Upload images?
- Allow changing sort
- On large screens, images should be the left half, every other input should be on the right half, capped at something like 600px width
- issues on Safari: see screenshot in Dropbox 2026-10-19T11:34:24
- expose photo property: visible_to_client
- deleting line items
- allow editing project.notes_for_crew and project.notes_for_office
- "save line item as template"?
- cleanup: maybe we don't need asr_joinings_and_leavings

Then think about "sending for proposal" at this stage of the design – a "send" button should mark the proposal as sent, show you the proposal page, and if you are logged in, give you an easy-to-copy url to send to the client.

## What project list screens do we need?

- Leads to estimate
- Proposals to submit
- Accepted projects (work orders to schedule)
- Work orders to work

## Things to turn into tickets maybe

- Can we delete the project_image records wherever line items are deleted during the import process, rather than where that stale_line_item_filter is being used in import_line_items?
- Upload each image in its own request, rather than 3-in-1
- some day, we will want to upload straight to Spaces from the browser
	- Presigned PUT URLs, so the browser uploads straight to Spaces. The Worker handles no photo bytes at all. presign_url already supports PUT.
	- Cost: the bucket needs a CORS rule, and a "finish" call is needed afterward. The JPEG check moves after the upload (a Range GET of the first 3 bytes, then delete the file if it fails). The presigned URL must be requested when the upload queue sends the photo, not when the photo is taken, or it can expire while the device is offline.
- Image caching needs to be a little more central, a little better-defined.  We have some hacky etags-in-querystrings in the image gallery right now

## Estimation

https://discord.com/channels/@me/256500497706385409/1547412310069346334

> Take pictures, create line item, add photos, mark photos as needed, add work order description.

- Take pictures
- Separate pictures into line items
- Pick line item types, hours, description
- List of photos gets shorter as you allocate photos to line items

## Create a lead

- Due date date picker needs to always be visible, but disabled when not "Has a due date"

## Logs

- Bot log
	- ~/.codex/sessions/YYYY/MM/DD/
	- ~/.claude/projects/-Users-joshduff-git-treebzns/

## List of screens to make

Keep iterating on the "create a screen" skill.

Client-facing
- View Invoice page
- View Proposal page
- View Work Order page
- Automatic emails
- Automatic SMS
- Accept payments

Project management
- Client
- Project list
- Project
- Scheduling: week/all jobs
- Scheduling: day

Worker
- Estimating (phone UI)
- Foreman/project check-in

Backend
- Settings page
- Permissions
- Edit crews



## Other

- Permissions
- Which email/sms triggers are necessary
- Use a trie thing for client search autocomplete
- DateTimeInput – maybe we can pull a single date picker out of it and use that on Create A Lead

## After the create-a-lead/project screens

Use the tree inventory.  Search it/filter.  Then show on a map.

# Sending sms/emails: queue

Work queue table with the work, `attempts` count, some way to mark it as claimed.

```sql
UPDATE ... SET claimed_at = NOW(), attempts = attempts + 1, next_attempt_at = NOW() + backoff WHERE id = ?
```

Use `waitUntil` in CFW to launch the worker to try to work that record after returning the response?

Cloudflare Cron Triggers run every minute, launch worker that attempts to work everything in the queue.

https://claude.ai/chat/f5f9361d-f698-43b1-9184-a0ab885d01ed

# Must-haves

Add screens descriptions for these, to motivate modeling and implementation.

- client billing
	- client card processing!
- ways for people to sign online – close rates CAN NOT get worse
- photos – probably markup
- sms, email notification
	- sms needs built-in chat UI somewhere.  Could it be the same UI as email?
	- probably need scheduling from day one
	- top priority: followups on estimates

# Little/vague stuff

- Input focus border needs to look the same everywhere (embrace the rounding I guess)
- Client page needs some kind of default filter so that it doesn't list everything – maybe "has open project" or something

# Customer-facing page for proposals/projects

# "Create A Lead" interface

- identify everything that needs to be an input when creating a lead - look at the schema
- basic text input

# Deploying

- Finish deploy
	- Add mysql user to prod database for CFW
	- add mysql environment variables to CFW
	- Wrangler deploy CFW from master

# Export/import

- Chrome extension
- Make `fetch` calls with cookies
- https://claude.ai/chat/a7d94343-6ef6-4cb4-9062-2b4796cf1e36
- some endpoint that clients and leads can be uploaded to

# some time

- auto-prettify
- Redirect to app after creating company
- livereload in browser
- safer migration deploys
	- set a variable when deploying
	- have a worker check that variable and pause prod api requests
	- run migration while paused
