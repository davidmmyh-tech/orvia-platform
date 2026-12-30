# Videos

**Status:** being built, started 2026-12-25 (the owner's decisions of that day, below). A product scene, the four rules of every video and "the Team chat decides" were added the same day (2026-12-25), run against the simulated models only. Built: the video as a kind of media and a file (ai-media.md, files-and-storage.md), and the Videographer in the API and the worker (its studio's routes, its tasks in a plan), and the dashboard's video studio with the review of a video, and asking the Videographer from the site's editor and a custom page's editor. A video in a post is built too (2026-12-25: posts-and-calendar.md, social-publishing.md), run against the simulated social provider only. Not built yet: a video on the store; its section below says what is agreed. Since 2026-12-25 (plan 17 stage 3) every video is a storyboard (The storyboard): scenes mixed freely, in the studio, on a chat's card and in a plan's line.
**Apps:** api (and its worker), dashboard, admin, sites, landing
**Flag:** `ai_video`. Off (the default): no video is asked for or made (`ai_video_closed`); a task waiting for one is paused, not failed. Videos already made stay, play and go out in posts. Pictures and 3D models are not touched by it (`ai_media`).

## What it is

The Videographer is a role of the team. It makes one short video from pictures of the business, as its **storyboard** says (since 2026-12-25, plan 17 stage 3: "a video can be anything depending on the plan's requirement"): scenes in the video's order, each one clip, of two kinds mixed freely:

- **A picture brought to life** (`picture`): a picture of the workspace becomes a moving clip.
- **The product in a setting** (`product`, "a product scene"): photos of one product are its references. A realistic still of that product in the setting is drawn from the photos, the product exactly as they show it, and that still then moves. The scene may follow one picture given as an example of a scene.

The scenes are joined into one video. Before storyboards a video was one of two kinds (`from`: `pictures` or `product`); such a video is still read, as a storyboard of one kind of scene (The storyboard, below).

The video can go out in a social post and be shown on the store.

Decided by the owner, 2026-12-25:

- Several pictures, one video: a clip per picture, joined in the order given.
- Asked from its own studio page, and given tasks by the Team chat in a campaign's plan.
- Asked from the chat too, since the Team chat hands work to any role (the same day): an item of the work it proposes.
- Used in posts, in a template's video setting and in a block of a custom page.
- Its own staff switch, `ai_video`, because a video costs far more than a picture.
- A product scene (the same day): "The Videographer can generate a scene to showcase a product from the product's images and make it animated; the images are references and the user can add a scene example to use. The video should never have people's faces, look realistic, and be product-centric. Never invent a product's look."
- The Team chat decides, the roles carry out, the person confirms (the same day): every choice about the work is the Team chat's, made in the chat and shown on the card. The Videographer is handed the decisions (what the video is made from, which pictures and their order, the shape, and for a product scene the scene, how many scenes and whether a scene example is followed) and decides nothing about what to make: it writes only what its craft needs, the still's description and the lines of movement. Asked directly by a person (the studio, the editors), the person made the choices in the form, and the role fills only what they left empty: a product scene with no scene written gets one from the brief and the store's look (`SCENE_TASK_DEFAULT`).
- Sound (the same day, plan 17 stage 4; it reverses "silent videos, no audio"): every video has light instrumental music, on by default, and a voiceover is an option, off by default. Sound is part of the storyboard, decided by the Team chat or by the person in the studio's form, shown on the card, the plan's line and the review, and changed before confirming (Sound, below). Run against the simulated models only.

## Flow

```mermaid
sequenceDiagram
  participant P as Person (studio) or the plan
  participant A as API
  participant W as Worker
  participant T as Text model
  participant M as Media provider
  P->>A: pictures (1 to 6), a note, a shape
  A->>A: a task for the Videographer, queued
  W->>W: each picture placed whole in the shape
  W->>T: the cut pictures and the note
  T-->>W: one line of movement per picture
  loop each picture
    W->>M: picture + its line, 5 seconds
    M-->>W: a clip
  end
  W->>M: join the clips
  M-->>W: one MP4
  W->>A: the file (temporary), its poster, the draft
  P->>A: approve: the file is kept
```

### A product scene

```mermaid
sequenceDiagram
  participant P as Person (studio, an editor) or the Team chat's card
  participant A as API
  participant W as Worker
  participant T as Text model
  participant I as Image model
  participant M as Video model
  P->>A: photos of the product (1 to 6), the scene, an example picture, scenes (1 to 3), a shape
  A->>A: refused with no photo, too many, scenes out of range, a file that is not a picture
  A->>A: a task for the Videographer, queued
  W->>T: the photos, the example, the scene, the rules
  T-->>W: per scene: a still's description and a line of movement
  alt the photos do not show the product well
    W->>A: failed, photo_mismatch (only the reading is charged)
  end
  loop each scene
    W->>I: the photos (+ the example, last) and the still's words, the rules
    I-->>W: a still (a working file), brought to the video's shape
    W->>M: the still as first frame + its line, the rules, 5 seconds
    M-->>W: a clip
  end
  W->>M: join the clips
  M-->>W: one MP4
  W->>A: the file (temporary), the first still as poster, the draft
  P->>A: approve: the file is kept
```

In the code the stills are all drawn first, one after the other, and then the clips are made a few at a time: a still that fails ends the video before any clip is asked for.

## States

A video is a task like any other ([plan-and-tasks.md](plan-and-tasks.md)): `queued`, `working`, `in_review`, then `approved`, `changes_requested` (made again, charged again), `failed` or `cancelled`.

## Rules

**The rules of every video** (`VIDEO_RULES` in `video-rules.ts`, decided 2026-12-25)

One fixed text, the same for both kinds. It is part of what the role is told (`VIDEO_NOTE`, `SCENE_NOTE`) and it is sent with every call to an image model, after the call's own words (`stillPrompt`). A video model is sent the same four rules in other words (`CLIP_RULES`, by `clipPrompt`): shorter, and only what the clip is, never what it is not. Both makers of video models whose guides were read advise it: [Google](https://docs.cloud.google.com/vertex-ai/generative-ai/docs/video/video-gen-prompt-guide) ("Not recommended: using instructive language or words such as 'no' or 'don't'") and [Runway](https://runway.com/resources/photo-to-video-tips) (writing "no camera shake" "often produces exactly that"; one primary movement; 20 to 40 words). The media port carries no negative prompt. Whether the model staff choose obeys it better is not tried.

1. **No people.** No person is added, and no hand, arm or body either. No person's face is ever shown.
2. **Realistic.** Real materials, light and physics. No cartoon, illustration or 3D-render look, no text or caption over it, no logo drawn in, no fantasy effect.
3. **Product-centric.** The product is the subject: whole, sharp and in frame for the whole clip, nothing covering or competing with it; the camera moves around it or toward it.
4. **A product's look is never invented.** Shape, colour, label, packaging and proportions are those of the pictures given: never changed, restyled, relabelled, deformed or multiplied, and no variant added. It is never opened or taken apart, and its inside never shown, unless the pictures given show it that way. With no photo of the product there is no product video (refused).

A picture that shows a person's face is not animated. The Videographer, the text model that is shown the pictures, is told to look at each one and, when any shows a face, to write no clip and answer with the marker `### Face: <numbers>`. The code reads it (`facesIn`) and the task fails as `picture_has_face`, with the pictures named in `campaign_tasks.face_file_ids` (`TaskWorkDto.faceFileIds`); nothing is sent to the video model, and only the reading is charged. The person is told which pictures, and that the team makes videos without people's faces. What this cannot catch: it relies on the text model reading the picture. A text model that reads no pictures is never shown them and says nothing; a model may miss a small, turned or blurred face, or call a drawn face on a label a face; and nothing looks at the clip, or at a product scene's still, after it is made, so a model that adds a person against the rules is seen only by the person who reviews the draft. For a product scene the marker is not used: the photos are not what moves, and the still is told to leave out everything around the product, people included.

**The storyboard** (`task-brief-rules.ts`, built 2026-12-25, plan 17 stage 3)

One shape for every video, wherever it is asked: the studio's form and a store's editors (`AskVideoDto`), the chat's card item (`video_work`) and a plan's line (its brief, `{"video": storyboard}`; [plan-and-tasks.md](plan-and-tasks.md), Briefs). One reader (`readStoryboard`) and one set of bounds.

```json
{
  "shape": "tall | square | wide",
  "loop": false,
  "note": "for the whole video, up to 300 characters",
  "scenes": [
    { "kind": "picture", "fileId": "a picture of the workspace", "line": "what happens in it" },
    { "kind": "picture", "picture": 2, "line": "in a plan only: the 2nd picture of the Designer's task" },
    { "kind": "product", "photos": ["photos of the product"], "line": "the setting", "example": "a scene example, or none", "shot": "how it is filmed, or none" }
  ]
}
```

- **Scenes** are in the video's order, each one clip of 5 seconds. At most 6 picture scenes (`PICTURE_SCENES_MAX`, the old `VIDEO_PICTURES_MAX`) and 3 product scenes (`PRODUCT_SCENES_MAX`, the old `VIDEO_SCENES_MAX`, since each is a still drawn and a clip made), so 9 at most and 45 seconds.
- **A picture scene** names a picture of the workspace (`fileId`) or, in a plan, the n-th picture of the Designer's task (`picture`, 1 to 8), which exists only once that task's draft is approved: a plan's video with such a scene waits for the Designer's task (`usesDesignerPictures`, `videoAfterPictures`), and one whose scenes are all its own starts at once. Outside a plan there is no such picture.
- **A product scene** names 1 to 6 photos of the product and may name one scene example. Several products are a scene each, from its own photos.
- **A line per scene** (200 characters, `BRIEF_LINE_MAX`) says what happens, or for a product scene the setting. It is what was decided: the Videographer writes how it moves, to the line. Left empty by a person asking directly, the role fills it; the Team chat always writes it.
- **`loop`** asks for a video that ends close to where it begins, for a place that plays it over and over (a store's page; the window opened from a store's editor starts with it on). It is asked for in words only (`LOOP_NOTE`: the last clip is written to end near the first clip's opening): **best effort**, since no model is given a last frame and nothing checks the result.
- **A scene with nothing to start from is no scene**: read from the Team chat or from storage it is dropped alone; sent by a person the ask is refused, not trimmed (`storyboardProblem`: `scenes` `isNotEmpty` or `arrayMaxSize`, `scenes.N.fileId` or `scenes.N.photos` `isNotEmpty`). A video is never made from words alone, and a product's look never made up.
- **A video asked for before storyboards** is read by the same reader: `{from: "pictures", fileIds}` is a picture scene per file; `{from: "product", fileIds, scenes, sceneFileId, note}` is that many product scenes of those photos, each with the note as its setting and the example. A task stored before has no brief and is read from its columns the same way (`storyboardOfTask`: `source_file_ids`, `format`, `scenes`, `scene_file_id`); a plan's video with neither is the Designer's pictures, in order.
- **What the Videographer is told** (`storyboardNote`): every scene in order, what it starts from and what was decided for it. One call writes all of them: with a product scene in the storyboard, under `### Scene n` headings (`Still:` for a product scene only, `Movement:` for every scene); with pictures alone, under `### Clip n` as before. The rules of every video and the stop on a person's face are unchanged.

**One-shot videos** (`video-shots.ts`, asked for by the owner: a simple video for social, with different ones to choose from)

A scene may name a **shot**: one unbroken shot with one movement. A storyboard of one scene with a shot is the simple video for a reel or a story (5 seconds, and its end card when it has one), and it is what the Team chat proposes unless more is needed (`SHOT_SHAPE`). Asked for different videos, it proposes one each with another shot.

| Shot | Its name | Good for |
| --- | --- | --- |
| `push` | Slow push in | any product; a launch, one clear message |
| `pull` | Slow pull back | showing where a product belongs: a table, a room, a gift among others |
| `arc` | Around the front | a product with a shape worth seeing: bottles, shoes, bags, devices |
| `rise` | Rising up | tall products and a proud first look: bottles, boxes, lamps |
| `slide` | Sideways slide | a set or a row of things, a shelf, a counter; calm and rich |
| `overhead` | From above | food, a set laid out, a gift box, small things |
| `light` | Passing light | glass, metal, jewellery, perfume, technology; premium |
| `steam` | Rising steam | hot food and drinks: coffee, tea, bread, soup |
| `cold` | Ice cold | cold drinks, ice cream, anything fresh or chilled |
| `breeze` | Light breeze | skincare, fashion, fabric, home, natural products; soft |
| `settle` | Falling pieces | an occasion, a gift, an offer to celebrate |
| `held` | Phone style | everyday, honest, as a customer would film it; home and local businesses |

- **Two fixed texts per shot**, sent by code and the same each time: how the scene's still is framed (`opens`, a product scene only) and what moves from its first moment to its last (`moves`). The Videographer is told both (`shotsNote`) and writes only what else in the picture stirs, with no camera of its own.
- **With a campaign's look**, the look gives the light and colours of the still, and the shot the movement: the look's own movement is left out of that clip (`styledMovement`).
- **For a loop** the Team chat is told to choose a shot whose camera is locked (`loops`). Nothing refuses another.
- **Chosen** by the Team chat or by the person, in the studio, on a plan's line and on the chat's card. With none ("Your team picks") the Videographer decides the movement, as before. A name that is not ours is read as none; sent by a person it is refused. A film the scroll plays has none.
- **Where the method comes from:** public video skills were read and only their method was taken: one camera idea per clip with a start and an end, say only what the first picture cannot show, a cause and what it visibly does in place of words like "dynamic", and move the light or the setting while the product stays rigid ([seedance-skills](https://github.com/LeoYeAI/seedance-skills), [cinematic-video-prompt-skill](https://github.com/Rylaispirit/cinematic-video-prompt-skill), both MIT). Left out, as they go against the four rules: people, transformations, drones and stunt cameras, turning a product to sides no photo shows. The words are ours.
- **Not tried on real models.** To look at in staging: that `arc` invents no side of the product, that `cold` and `settle` leave its label clear, and that each still leaves the room its movement needs.

**Storyboards the Team chat knows** (`STORYBOARD_IDEAS` in `task-brief-rules.ts`, decided 2026-12-25, plan 17 stage 6)

The owner asked for an offer video, a collection video, a looping one, a detail one and an occasion one, and decided that "a video can be anything, depending on what the plan requires". So these are not kinds: nothing in code, in the API or in a form knows one from another. They are one fixed text of guidance (under `STORYBOARD_IDEAS_MAX`, 900 characters, as it is paid for with every plan and every reply), said to the Team chat wherever it is told a storyboard's shape: with a brief (`BRIEF_SHAPE`: a plan's line and a chat's campaign) and with the chat's own video (`VIDEO_WORK_SHAPE`, the `video_work` kind). It opens by saying they are patterns, not a menu, that any other storyboard the goal needs is as good, and that each stays within the four rules. Each pattern uses only what a storyboard already holds:

| Pattern | What the Team chat is told | What it is made of |
| --- | --- | --- |
| Offer | the product in every scene, then an end card with the offer, the price and the store's address or its WhatsApp number, each only if it exists (the business's phone and where it is may go on it too) | scenes of either kind; `on.end` with `offer` (a discount by its id), `price` (a product by its id), `storeAddress` or `whatsapp` |
| Collection | up to 3 products (`PRODUCT_SCENES_MAX`, read from the constant), a product scene each from its own photos, in an order that tells something; an end card with the store's address | one product scene per product; `on.end` with `storeAddress` |
| Looping opener for a store's page | wide, one or two scenes, `loop` on, no end card, logo or music | `shape: wide`, `loop: true`; a loop has no end card whatever is written, and its logo and music are off unless asked for |
| Detail close-up | a picture scene of a close photo the person sent, never a product scene; with none close enough, it asks for one and invents no detail | a picture scene with `fileId` |
| Occasion (Ramadan, Eid, a sale, a season) | only when the goal calls for it: the setting, the light and the music's mood carry it; nothing religious on the product, its look unchanged | a scene's `line`, `sound.music.mood`; the occasion's own words only as the end card's free line |

What the patterns cannot do, as built:

- **A collection by product scenes is 3 products at most.** More products fit only as picture scenes (up to 6) of pictures that exist; the text does not say so, to stay short.
- **A detail is never drawn.** A product scene shows the product whole (rule 3, and a photo where the product is cut off by the frame is left out as a reference), so a close-up is only a close photo the person sent, brought to life. A plan asked for on the plan page is given no photo, so it can write none. Rule 3 ("whole, sharp and in frame") is still sent with that clip, as with every clip: how a video model treats a close photo under it is not tried.
- **The Team chat is told today's date** with every reply and plan (since 2026-12-26), not a calendar of occasions: the text still says "only when the goal calls for it", and it asks when it is not sure when one falls.
- **A plan cannot ask** the person for a closer photo (its answer is the plan alone); there it writes no detail scene. In a chat it asks.
- The `video_work` item's words now name `on` (`"on": what is put on it, as on a brief's video`): the reader always took it, and an offer's end card needs it said.

**The ask** (`video-rules.ts`, `VideoWork.ask`)

- A storyboard (above). The rest of this list is what a picture scene takes; a product scene's own rules follow it.
- 1 to 6 pictures (`VIDEO_PICTURES_MAX`), each a picture of the workspace (a photo, the logo or a design the team made), in the order of the video. A video is never made from nothing: an ask with no scene is refused (`storyboardProblem`), and a plan's task with none fails as `photo_missing`. A picture deleted before the task runs is left out, and the video is made of the others.
- Each picture is 5 seconds (`CLIP_SECONDS`), so a video is 5 to 30 seconds. Where the model in use makes no clip that long, the nearest length it makes is used (`clipSeconds`); the options say which.
- One shape for the whole video (`VIDEO_SHAPES`): `tall` (9:16, 720 by 1280, reels and stories, the default), `square` (1:1, 960 by 960) or `wide` (16:9, 1280 by 720). Each picture is placed whole in it by plain image work before it is sent (`fitToShape`), so every clip has the same size and no product loses a side. Until 2026-12-26 it was cut around its centre, and a square photo of a bag in a tall video lost both its ends. The room left at two sides shows nothing invented: the edge's own colour where the photo's ground is even, else the same picture enlarged and blurred behind it. A picture whose shape is within 2% of the video's fills it. The logo's corner then falls on that room for a square photo in a tall video; it is not checked against the picture otherwise. The Videographer's lines keep the whole subject in the frame: a still camera or a very slight move. The shape is stored with the task as the picture format of the same name (`campaign_tasks.format`); `portrait` is not a video's shape.
- A note of what should happen is optional (300 characters, `VIDEO_NOTE_MAX`). With none, the pictures say what the video is of.
- The clips themselves are made without sound (a model that can add sound is told not to): the video's sound is made apart and mixed on after they are joined (Sound, below).
- While `ai_video` is off the ask is refused (`ai_video_closed`) and the options say a video cannot be made. With the switch on and no video model ready (none set and priced, or the AI gate closed) the ask is taken and its task waits.

**A product scene: the ask**

- 1 to 6 photos of one product (`PRODUCT_PHOTOS_MAX`, the product shots' own bound; the image model in use may take fewer, and the options say how many: the first ones are used), the main one first. They are references, never frames of the video. An ask with none is refused (`scenes.N.photos`, `isNotEmpty`): a product's look is never made up.
- An optional scene example (`example`, per scene): one picture of the workspace. Its setting, light, mood and framing are followed; never its product, text, logo or people, and it is not shown in the video. One deleted before the task runs is left out, and the video is made without it.
- 1 to 3 product scenes (`PRODUCT_SCENES_MAX`), each 5 seconds, beside the picture scenes. Each is stored in the task's storyboard (`campaign_tasks.brief`).
- The setting in words is the scene's line. Optional for a person asking directly: left empty, the Videographer fills it from the brief and the store's look. The Team chat always writes it (From the chat).
- The shape as for any video.
- Refused before anything is queued: `ai_video_closed`; `ai_media_closed` while pictures are off, since its stills are pictures; no photo, too many, a file that is not a picture of this workspace (`fileIds`), a scene example that is not one (`sceneFileId`, `exists`), scenes out of range (`scenes`, `min` or `max`). A video made from pictures reads no `scenes` and no `sceneFileId`.

**A product scene: making it** (`TaskRunner.video`, the one path for every storyboard)

- The Videographer is told the product scene's own instructions (`SCENE_INSTRUCTIONS`, in place of the role's, as the Designer is for product shots) and is shown the product's photos and then, last, the scene example. In one call it writes, for each scene, a block `### Scene n` with `Still:` (what is around the product: setting, composition, light) and `Movement:` (what moves around the product, then the camera). It never describes the product's look: the photos are the truth about it.
- It checks the references as the Designer does for shots: what is wrong only around the product is left out by the image model; photos that do not show the product well enough to draw it without making it up, or a task that asks for something no photo shows, are answered with `### Photo: …` and no scene. The task then fails as `photo_mismatch` (`photoRefusedIn`), with nothing drawn.
- `splitScenes` always gives exactly as many scenes as asked: a scene the Videographer left out is a plain setting (`SCENE_STILL_FALLBACK`), a movement left out a slow push in (`CLIP_FALLBACK`).
- Each still is one call to the image model (`team.video_still`), with the product's photos as its inputs and, when the model takes a second picture, the scene example last; its prompt opens on "The product from the photos, unchanged…", then the scene, says the example is only an example, and ends with the rules (`stillPrompt`). It is drawn in the picture format of the video's shape (square where the model refuses that shape), then brought to the video's own size by plain image work. With an image model that takes one picture the example is not sent: the Videographer saw it, and its words carry the scene.
- The stills are working files (`working`): steps on the way, not files of the workspace and not drafts of their own. The first is the poster.
- Each still is the first frame of a clip made from its movement line and the rules; the clips are joined as for any video.
- Charging: the text call, each still under its own hold as it is made, and the video under its one hold. A still that fails ends the task as failed, with the stills made before it still paid for and no clip asked. The task waits (nothing written, nothing charged) while a video or a picture cannot be made (`ai_video_closed`, `ai_media_closed`, `ai_unavailable`).
- The draft is the video; its text is each scene's still and movement, as they were sent (`joinScenes`), so the reviewer sees what was asked of the models.
- Asking for changes writes every scene again from the last ones and the note, and draws every still and makes every clip again, charged again.

**Making it**

- The Videographer (a text model) sees the pictures, already in the shape, and writes one line of movement per picture: what moves and how the camera moves. It adds no product, person, text or logo that is not in the picture, and never describes sound (`VIDEO_NOTE`, said with the role's instructions, which end with the rules of every video). A picture that shows a person's face stops the task (above). A text model that reads no pictures is told so, and writes a movement that suits any picture.
- It answers with one block per picture under a `### Clip n` heading. `splitClips` always gives exactly one line per picture: a picture it wrote no line for gets a fixed, neutral one (a slow push in, `CLIP_FALLBACK`), so a video is never short of a clip because of how the answer was written. The draft's text is those lines, as they were sent.
- Nothing is written, and nothing charged, while a video cannot be made: the switch and the model are checked before the text model is asked, and the task waits (`ai_video_closed`, `ai_unavailable`), as it does for credits, a plan or the brief.
- A clip is one call to the video model with the picture as its first frame, asked with its line and then the rules (`clipPrompt`). Clips are made a few at a time. The join is one more call, to the provider's own video tool; our server runs no video software.
- One hold covers the whole video before anything is sent: the model's highest price per second for every second, plus the join. What is charged is what the provider says each call cost. A clip that fails ends the video as failed; clips already made are still paid for.
- The poster is the first picture, in the video's shape.
- The task's credits are the text call's and the video's together. A video that fails ends its task as `failed`; the person runs it again (studio work) or the campaign's plan does.
- Asking for changes makes the whole video again: the Videographer writes every line again from its last lines and the note, and every clip is made and charged again. There is no "one clip again", and no second preview (that is a 3D model's alone).
- The file is temporary like every file the team makes, and kept when the draft is approved or the video is used in a post or on the store.

**From the chat**

Since 2026-12-25 (plan 17 stage 3) the item is a storyboard: the Team chat writes the scenes, what each starts from and its line, the shape and whether it loops; the card shows it scene by scene, and its edit window is the storyboard editor with no way to add pictures (they are the ones sent in that chat). Where the lines below say `from`, `scenes` and `sceneFileId`, read the scenes of the storyboard: an item written that older way is still read.

- The Team chat decides everything about the video and writes each choice in the item, and says each in its reply (`about`: "you decide …; never leave a choice to the role"): what it is made from (`from`), which pictures and in what order, the shape, and for a product scene the scene itself (`note`, never empty from the chat: an item without it is dropped), how many scenes (`scenes`) and whether a picture the person sent as a scene example is followed (`sceneFileId`). The card shows every one of them, and each can be changed in the item's edit window before confirming.
- It proposes a product scene when the person wants a video that shows a product, from photos of that very product sent in this chat, under the product shots' reference rules (it checks each photo, leaves out one where the product itself is not shown well and asks for a better one). It is told the four rules and never proposes against them.
- The item (`video_work`, registered in `team-proposals.ts`; ai-and-chat.md, Proposals): 1 to 6 pictures the person sent in that chat, in the order of the video, a note and a shape; for a product scene also `from`, `scenes` and `sceneFileId`. Offered only while `agents` and `ai_video` are on; with the switch off the Team chat is not told of it.
- Only pictures sent in that chat: any other file id is left out, and an item left with none is dropped (`keepPictures`); a scene example that was not sent there is left out, and its video still stands. The same rule as a product's photos: a video is never made from words, or from a picture the person did not choose.
- Confirming the card asks through the studio's own service (`VideoWork.ask`), so the task, its checks, its charge and its review are the studio's. The item then links to the studio. Refused (the switch went off since, a picture is gone), the item says why and the card's other items still start; confirming again tries it again.
- A video of pictures the team has not made yet cannot be one work: the item cannot name pictures that do not exist. The Team chat proposes the Designer's pictures alone and says plainly that the video is asked for after they are made and approved. Inside a campaign the video is a task of the plan instead (below), which does wait for the Designer's task.
- The Team chat is told that a video costs far more than pictures: proposed only when the person asked for one or the goal clearly needs it, and said so in its answer.

**In a campaign's plan**

- The Team chat may give the Videographer a task, only while `ai_video` is on (`Plans.makers`: with it off, a plan with a video is not a valid plan). It is told that a video costs far more than pictures, to plan one only when a video serves the goal, and at most one (`PLAN_SHAPE`).
- A plan's video is whatever its storyboard says (since 2026-12-25, plan 17 stage 3): the line's brief carries it, product scenes and picture scenes mixed freely, a picture scene being a picture the person sent or the n-th picture of the Designer's task. Its product scenes are drawn from the photos the campaign carries (those sent in its chat); the person can change the storyboard on the plan before approving.
- With no storyboard, the task waits for the Designer's task and uses that task's pictures, in their order (the first 6). A video line the Team chat planned beside the pictures, waiting for nothing, is read as waiting for the Designer's line and moved after it (`videoAfterPictures`).
- With no Designer's line to wait for, the video is made of the photos the person sent in the chat (`Plans.adopt` gives them to the line). With neither, the plan is still accepted, and its task fails as `photo_missing` without anything being asked or charged.
- A plan's video with no storyboard names no shape: it is tall; one with a storyboard has its shape (`format`). Its task is created with `make = video`, like one asked in the studio.
- Its drafts are never approved by themselves: a person looks at every video (it is not in `AUTO_APPROVE_ROLES`). The one exception is a film the fill action asked for a store that is still a draft (`sites/fill.md`, The film).
- Approving a campaign's video keeps its file (`Files.keepAmong`), since it is made to go out in a post or be shown on the store; where storage refuses it, the draft stays in review.

**In a post**

- A campaign's post gets the Videographer's video the way it gets the Designer's picture: the video of the same chain of work (`videoTaskFor`), on every post of Instagram and TikTok (`VIDEO_FIRST_CHANNELS`) and, on the other channels, on a post that has no picture (`getsVideo`; posts-and-calendar.md, A post's video). A post with a video goes out as a video; its picture, when it has one, is the cover where the channel shows one.
- A video approved after the campaign's posts were stored is put on them then (`Posts.attachVideo`); a post that went out is never changed.
- The person can take the video off a post in the calendar, and the picture goes out instead; the campaign's video can be put back. No other file can be picked yet.
- A channel refuses a video outside its limits before sending (`video_shape`, `video_too_long`, `video_too_large`), and one the channel does not take when it is sent fails the post as `video_not_taken`; each channel's limits are in social-publishing.md (What each channel accepts). A video whose file is gone falls back to the picture.
- It is sent to the social provider as a stream from our storage, never held in memory, and said to be made by a model to the channels that have a field for it.

**On the store**

- A template may have a `video` setting (a new kind of field): the merchant picks a video the team made, never an address. The Web designer never sets it.
- The Videographer can be asked where the video is needed (owner, 2026-12-25): beside a template's video setting in the site's editor and on a custom page's video block. It is the studio's ask (pictures, a note, a shape, the same endpoint), and the editor puts the video in that place when the draft is approved there. Only a person asks: a fill never orders a video.
- A video asked from an editor is still a draft first: nothing on a public store changes until the person approves it. The window says so before approving (`approveNote`, the place's own words), and approving in that window is what puts the video in the place: a draft approved anywhere else (the studio, the tasks page) is only kept, and is then chosen from the place's list.
- The place remembers its ask while the task is open (`useVideoPlace`): a template's setting in the browser's tab, per workspace, template and setting (session storage; in memory when the browser refuses it), a custom page's block for as long as its canvas stands. Nothing is stored on the server for it: the task is the studio's, and shows in the studio and the tasks page like any other. A task that is approved, discarded or gone is forgotten by the place.
- A custom page's video block takes either a YouTube or Vimeo address (as before) or a video of the workspace.
- A public store's video is copied to the storage's `public/` folder with its poster, like its pictures, and served by the sites app. A draft and a preview ask through the API.
- A video on a store's page starts muted, plays inline and loads only its poster until it is near the screen. One that has sound (`StoreVideoDto.sound`, `ShownVideo.sound`) and plays by itself gets a button that turns the sound on, and off again (the kit's `StoreVideo`, the store's words `video.unmute` and `video.mute`): a browser starts no video with sound by itself, and no page should. A video to watch (a custom page's block, with the browser's controls) is not muted when it has sound, since the visitor starts it. A video that loops is asked with no music by default, because the place that loops it (a template's opening) plays it muted; the person can switch music on in the form.

**Sound** (`video-sound-rules.ts`, `MediaRunner`, decided 2026-12-25)

- A storyboard carries the video's sound (`Storyboard.sound`, one shape in `task-brief-rules.ts`, the same for a plan's line, the chat's `video_work` item and the studio's ask): `music: { on, mood }` and `voice: { on, script, language, voice }`. Left out, it is light music on and no voiceover (`defaultSound`); for a video that loops, music is off. A storyboard stored before sound reads the same way, except on a task whose video was already made, which reads as the silent video it is (`storyboardOfTask(task, made)`).
- **Music** is on unless switched off. Its mood is one line (120 characters, `MUSIC_MOOD_MAX`); left empty, the Videographer writes it from the campaign's direction and the store's look (a `### Music` block after its clips), and with nothing from anyone it is "calm, warm and light" (`MUSIC_MOOD_DEFAULT`). Every piece of music is asked with one fixed text after its mood (`MUSIC_RULES`, `musicPrompt`): instrumental only, original (never a known song or "in the style of" anyone), light and low under a voice, and able to end anywhere. It is asked as long as the video, and no words are ever sent to be sung.
- **A voiceover** is off unless switched on. One voice over the whole video, in Arabic or English (`ar` is Egyptian Arabic, always; the default is the language of the workspace's content, `VideoWork.languageOf`), in a voice of the speech model (its first for the language when none is chosen). The script is the person's own, spoken exactly as written and never shown to the Videographer to change, or, left empty, written by the Videographer to the storyboard (a `### Voiceover` block, in Egyptian Arabic as people speak it when Arabic). A script holds 13 characters for each second of the video (`VOICE_CHARS_PER_SECOND`, `scriptMax`, 585 at most): the person's own script longer than that is refused when asked (`sound.voice.script`, `maxLength`), and one the Videographer wrote too long is cut at the end of a word. The script is shown with the draft in review.
- **Making it**: after the clips are joined, the music and the voice are made at the same time (one call each to the media provider), then one more call mixes them onto the joined video with the provider's own tool (our server runs no audio or video software): the music is brought down to a quarter of its level, pressed lower while the voice speaks, and faded out over the last second and a half; the picture is copied, not encoded again. One hold covers the clips, the join and the sound, and each call to the provider is a row of `ai_calls` with its `step` (`clip`, `join`, `music`, `voice`; the call the video ended with is the action's own row). Sound never fails a video: a part that could not be made is left out and the draft says so (`failed`), and the video without sound is what is kept.
- **The Team chat and the plan offer only the sound that can be made** (2026-12-26, stage 12; `soundShape`, `soundMakesNote`): while no music model or no speech model can be used they are told that none is planned or promised.
- **The models**: music and speech each have a default model (since 2026-12-30; before, none until staff chose one), used until staff choose another in `/ai` (`ai_settings.music_model`, `speech_model`). While no music model can be used (no provider, or its prices cannot be read) a video asked with music is made without it and its draft says music was not available (`unavailable`), never a failure, and the form says so beforehand (`videoWork_options`, `sound.music.available`). With no speech model that can be used, or none with a voice for Arabic or English, a voiceover is not offered (`sound.voice.available`, the voices and their languages), and an ask with one is refused (`sound.voice.on`, `unavailable`).
- **The draft's sound** (`TaskDraftDto.sound`): for music and for the voice, `on`, `off`, `unavailable` or `failed`, with the mood the music was made in, the script, its language and the voice. Null for a video made before sound.
- **Changing the sound alone** (`videoWork_changeSound`, `VideoWork.changeSound`, `MediaRunner.startSound`): the joined video without its sound is kept as a working file of the task (`campaign_tasks.silent_file_id`; a video with no sound is its own), so on a draft in review the sound is made again on the video as it is: no clip and no join, and only the music, the voice and the mix are charged, under their own action (`team.video_sound`). The body is the sound the video is to have, which replaces the storyboard's. A voiceover switched on with no script is written by the Videographer from the lines of the clips it made, or the script of the draft before is spoken again when it was in the same language. With music and voice both off the next draft is the video with no sound, and nothing is charged. The work says whether this is possible (`soundChangeable`): the working file is deleted with the temporary files, and after that the sound changes only by making the video again (`video_sound_unchangeable`).
- Under `ai_video`, like the rest of a video. A video's sound is not sent anywhere on its own: there is no sound file a person keeps, only the video.

What the provider's reference shows, read 2026-12-25 (`plans/providers/runware/openapi/*.json`, `docs/providers/runware/reference/models-api.md`), and what it does not:

- **The mix** (`ffmpeg.json`): the provider's FFmpeg tool takes 1 to 10 inputs by public address, each with its own options, a filter graph, maps and output options, at $0.02 per GB-second. It does not say which filters its build has (the mix uses `atrim`, `volume`, `afade`, `apad`, `asplit`, `sidechaincompress`, `amix`, and `-stream_loop` on the music's input), nor a limit on an input's size.
- **Music** (`ace-step-v1-5-turbo.json`, `minimax-music-2-6.json`, `google-lyria-3-clip.json`): a model that takes a length (30 to 300 seconds) and can be told to leave voices out is the one that fits; one with an `instrumental` switch fits too; one with neither is refused when chosen (`not_instrumental`). Prices are per piece or measured per run. No file says anything about commercial use or who owns what is made.
- **Speech** (`xai-tts.json`, `inworld-tts-2.json`, `minimax-speech-2-8.json`, `heygen-voice-1-0.json`, `fish-audio-s2-1-pro.json`, `google-gemini-3-1-flash-tts.json`): text, a voice and a language, priced per character (per byte or per token for some). One lists Egyptian Arabic by its own code (`ar-EG`); the others list Arabic alone or name voices by language. Nothing says how any voice sounds in Egyptian Arabic.
- **Sending a file up** (`mediaStorage`): returns an address the tool can read, used only when the sound is changed alone (the provider no longer has the joined video). Its size limit and cost are not shown.
- The catalog's capability for sound made from words does not tell music from speech: both lists offer the same models, and which one a model is shows when it is chosen and read.

**Files**

- A video is a file of kind `generated_video` (`video/mp4`), with its width, height and length. It shows in the files page with a player.
- Files are served with byte ranges (`Accept-Ranges`, 206) so a player can seek.

### A film played by the scroll

Owner, 2026-12-26. A store template may open on a film that the page's scroll plays, forward and back, never by itself ([sites/templates.md](sites/templates.md), "Premiere"). It is a storyboard with `scroll: true`, asked by the fill action or from the setting in the editor, always to the template's own plan.

- **Its scenes are moments of one shot, not scenes.** One set, one light, one camera height. A still is drawn for each moment from the product's photos; each later one is also given the first, as the same photograph a little later (`MOMENT_PROMPT`). A clip then moves from each moment to the next, its first and last picture both given (`VideoRequest.last`), so 3 moments are 2 clips (`filmOf`).
- **Only what the photos show.** The Videographer is told it plainly (`SCROLL_NOTE`): a moment never shows a view, an inside, a part or a state no photo shows. A product is opened or taken apart only when a photo shows it that way; otherwise the moments are a turn, a light that comes on, a step closer. It must read as well backwards as forwards, with calm space on both sides for the page's words.
- **Where the models cannot do it** (the video model takes no last picture, or the image model only one): the first moment alone, one unbroken clip. Nothing is drawn that is not used.
- **Written so a scroll can move through it**: the joining tool writes it again with every picture whole, 12 a second, with no sound (`JoinRequest.scrub`), 1600 by 900 for a wide screen and 720 by 1280 for a phone (`FILM_SHAPES`).
- Silent, with no logo, end card or loop: the page writes its own words over it. Its sound cannot be changed.
- The page fetches it whole, near the screen only, and moves its time with the scroll (`ScrollFilm`). With no script, with reduced motion or if it does not load, its first picture stands there and every word is readable.

### What goes on a video

Decided 2026-12-25 (plan 17, stage 5; the items, their sources and "left off" are in ai-media.md, What goes on). A storyboard's `on` says it: `{ logo, end: { on, items, productId, discountId, text, language } }`.

- **The logo** sits at the top for the whole video, at the place and size it has on its campaign's pictures (`logoSpot`: on the side the campaign's headlines keep). On unless the storyboard says no; off for a video that loops unless asked for, since the page it loops in shows the logo itself. A business with no logo gets a video without one, and its draft says so (`no_logo`).
- **The end card** is a still frame after the last scene, shown for 3 seconds (`END_CARD_SECONDS`): the logo and the chosen items centred on the brand's main colour, in its fonts (`endCard`). Off unless the storyboard says so. A video that loops has none, whatever was written. A card with nothing left to show (everything chosen is missing) is not made.
- **Its length counts.** A video is its clips and its card (`videoSeconds`): the file's length, the length the music is made to and a script may fill, the hold, and so what a channel's limits check. The sound runs on under the card: the mix is made to the whole length.
- **Neither is drawn by a model.** The logo is drawn by plain image work on a see-through picture of the video's size (`logoOverlay`), the card as an opaque one, and the media provider's own video tool puts both on while it joins the clips (`joinVideos` with `overlay` and `ending`). Our server still runs no video software. A video of one scene, which was not joined before, goes through the join when something is put on it, and that call is paid for like any join.
- **Chosen** in the studio's form (a switch for the logo, a switch for the card with its items), on a plan's line and on the chat's card, all one editor; read only on the draft, with what was left off.
- **Changing the sound alone** keeps the video as it is, card and logo included: they are in the video kept without its sound.
- A storyboard kept before 2026-12-25 says nothing of it: one not made yet carries the logo and no card; one already made reads as the bare video it is.

## Routes

### Pages

| App | Path | Who can open it | Otherwise |
| --- | --- | --- | --- |
| dashboard | `/w/$workspaceId/team/video` (the video studio) | members | a notice in the page's place with `agents` off; with `ai_video` off the page opens, a notice stands in the ask's place and the videos made stay |
| dashboard | `/w/$workspaceId/team` (the room: the Videographer's desk) | members | as the room |
| admin | `/ai` (the video model, its prices, numbers) | staff admins | editors are sent to the CMS |

### API

| Endpoint | operationId | Who |
| --- | --- | --- |
| `GET /v1/workspaces/{workspaceId}/team/video-work/options` | `videoWork_options` | a member |
| `POST /v1/workspaces/{workspaceId}/team/video-work` | `videoWork_ask` | a member |
| `POST /v1/workspaces/{workspaceId}/team/video-work/{taskId}/sound` | `videoWork_changeSound` | a member |
| `GET /v1/workspaces/{workspaceId}/files/{fileId}/content` | `files_content` (now with ranges) | a member |
| `PUT /v1/workspaces/{workspaceId}/posts/{postId}` | `posts_save` (`video`: off, or back on) | a member |

Reviewing, approving and asking for changes are the tasks' own endpoints ([plan-and-tasks.md](plan-and-tasks.md)).

## Actions

| Action | Where | Calls | While waiting | Result and errors |
| --- | --- | --- | --- | --- |
| Ask for a video | the studio: first what kind, **From pictures** or **A product scene**. From pictures: pictures picked from the files (or uploaded there) and put in order with earlier and later buttons, a shape, an optional note. A product scene: photos of the product itself (the product studio's guidance, and that it is shown as the photos show it, never made up, with no people), an optional scene example (one picture, an example only, not shown in the video), how many scenes (1 to 3), the scene in words (optional), a shape. The length is said before asking, never a price | `videoWork_options`, `videoWork_ask` | the button loads | the task, in the studio's list, which follows it by itself; said above the button before sending: no scene, a scene with no picture, a product scene with no photo, too many scenes; the API's refusals (`validation_failed` for `scenes`, `ai_video_closed`, `ai_media_closed`, `team_closed`) as their words. Since 2026-12-25 (plan 17 stage 3) the form is the storyboard editor (`StoryboardEditor`, the same on a plan's line and a chat's card): scenes as summary rows in the video's order, added (pictures from the files, each a scene; a product scene, which opens to take its photos, an optional scene example and its setting), opened one at a time, moved earlier or later, removed; then the shape, a loop switch and a note for the whole video. A task that cannot run yet waits with its reason (`ai_video_closed`, `ai_unavailable`, `credits_exhausted`, `plan_required`, `brief_incomplete`) |
| Ask for a video where it is shown | a template's video setting in the site's editor, or a video block's panel in a custom page's editor: **Ask the Videographer** opens a window with the studio's ask, opened on the shape that suits the place where it names one; owner and admins | `videoWork_options`, `videoWork_ask`, then `task_get` while it moves | the button loads; then the window shows the work's status ("your team is making it"), read again every 5 seconds. It can be closed: the place says a video is being made, then that it is ready to review, or that it was not made, and opens the window again | in review the window shows the draft as below, with what approving does in that place said first (public at once on a published store; a custom page's block when the page is published). Approving puts the video there and closes; asking for changes, discarding and running a failed one again are the review's own. The ask's refusals as in the studio; the work not loading says so with Try again; with `ai_video` off the place says so and offers no ask ([sites/editor.md](sites/editor.md), [sites/custom-pages.md](sites/custom-pages.md)) |
| Ask for a video in the chat | confirm the Team chat's card, where the video is one item of the work (ai-and-chat.md, Proposals); members | `chat_confirmProposal`, then `VideoWork.ask` | waits for the API: the card's button is busy | the item says "Started" and links to the studio; refused (`ai_video_closed`, `validation_failed`, `team_closed`), it says why and the card's other items still start |
| Review | the studio, the tasks page | `task_get` | a loader | what it is made from (pictures, or a product scene and its number of scenes), the player in the video's shape (its poster first, never starting by itself), a download, the line written for each clip or each scene's description and movement, the pictures it is made of or the product's photos and the scene example it follows; a video that stopped for a person's face says so and which pictures (`picture_has_face`, `faceFileIds`); a file that is gone or cannot be played says so. Under the draft, the credits it used (`draft.credits`: the text and the video of this version, as charged; said after it is made, never before, and for every role's draft) |
| Approve | the review | `task_approve` | the button loads | the file is kept; a campaign's video approved after its posts were stored is put on those that can still change (`Posts.attachVideo`); `storage_full`, `plan_required`; `forbidden` for studio work approved by someone who does not manage the workspace's files |
| Ask for changes | the review | `task_askChanges` | the button loads | made again, charged again |
| Choose the sound | wherever a storyboard is edited (the studio's form, a plan's line, the chat's card): **Light music** with its mood, **Voiceover** with its language, voice and script | with the storyboard | as the storyboard | music that cannot be made now is said under its switch and the video is still asked; a voiceover that is not offered cannot be switched on; a script longer than the video holds is said under it at once and not sent (`brief.problem.script`) |
| Change the sound | the review of a video, while its work says `soundChangeable`: **Change the sound** opens the sound's editor | `videoWork_options`, `videoWork_changeSound` | the button loads; the card then says the sound is being made again and the video stays | a new draft with the same video and its new sound, charged for the sound alone; `task_not_in_review`, `video_sound_unchangeable`, `validation_failed` under the sound's fields |
| Run again | a failed or waiting video (studio work) | `task_retry` | the button loads | queued again; `task_not_retryable` |
| Discard | the review (studio work) | `task_discard` | the button loads | the draft is gone; `task_not_cancellable` for a plan's task |
| Take a post's video off, or put it back | the calendar, a post's window | `posts_save` | the button loads | posts-and-calendar.md, Actions |

## Data

- `campaign_tasks.make = video` (the enum `TaskMake`, mirrored by `TASK_MAKES`), with its pictures in `source_file_ids` (empty for a plan's video that uses the Designer's) and its shape in `format` (null: tall). `make` stays `video` for both kinds, so the review, the posts and the editors treat a product scene as any video.
- `campaign_tasks.brief`: the video's storyboard (`{"video": …}`, JSON read by `readStoryboard`), answered as `TaskWorkDto.brief`. `source_file_ids` holds every file it names (pictures, photos, scene examples), so the files are found without reading it.
- `campaign_tasks.scenes` and `scene_file_id`: written by videos asked before storyboards (how many product scenes, and the scene example) and read only for those (`storyboardOfTask`); nothing writes them now.
- `campaign_tasks.error = picture_has_face` with `face_file_ids`, the pictures that show a face; emptied when the task runs again.
- A product scene's stills: `workspace_files` of kind `generated_design` with `working = true`, deleted with the temporary files; never in a draft.
- `task_drafts`: `file_id` is the video, `text` the lines it was made from, `credits` what the text and the video cost together (answered as `TaskDraftDto.credits`), `sound` what its sound is (JSON read by `readDraftSound`; null before sound).
- `campaign_tasks.silent_file_id`: the video without its sound, a working file (`workspace_files.working`), and `change_sound`: true while the sound alone is being made again.
- `workspace_files.sound`: the video has sound. `ai_settings.music_model`, `speech_model`; `ai_media_models` rows of kind `music` and `speech`, a speech model's with its `voices` and `text_max`.
- What goes on it is in the storyboard (`campaign_tasks.brief`, `video.on`); `task_drafts.left_off` is what was chosen and is not on the draft. The logo's overlay and the end card are never stored: made in memory, handed to the provider for the join and removed from its storage after.
- `workspace_files.kind = generated_video`, with `duration_ms`.
- `ai_settings.video_model`; `ai_media_models` rows of kind `video` with their seconds.
- `posts.video_file_id`: the post's video, a workspace file; null for none, once a person took it off, and once the file is deleted.
- Retention: nothing new. A video is a workspace file and follows the files' rules; a task and its draft follow the tasks'. The video without its sound is a temporary working file like a product scene's stills: it is deleted on the temporary files' day, and nothing else points at it. The music and the voice are never stored: they exist only at the provider until they are mixed.

## Admin monitoring and controls

- The flag `ai_video` (the kill switch).
- `/ai`: the video model in use (staff choose it), its prices as read from the provider, and videos made, failed, cost and credits.
- `/ai`: the music model and the voiceover model (the provider's default until staff choose another), their prices, and a speech model's voices for Arabic and for English. Their calls are counted with the video they belong to (`ai_calls.kind = video`, `step` `music`, `voice`), so their own rows show the model alone. Neither can be switched off alone: the switch is the flag `ai_video`, and a person can turn a video's music off.
- Team tasks: the Videographer's tasks by status, with the stuck and failed ones (a failure's reason worded there, `picture_has_face` included), and its AI calls by kind of work (`team.video`, `team.video_still`, `team.task`), like every role's.
- A product scene has no flag of its own: it needs `ai_video` and `ai_media` both.
- The spend cap and the credit price are the ones every AI call is under.

## Before going live

- The video model and the provider's join tool have only been run against the simulator. Try one real video in staging before the flag is on.
- A product scene and the four rules have only been run against the simulated models. Before the flag is on, try in staging: that the image model keeps the product as the photos show it at each shape, that it follows a scene example without copying its product or people, that the video model takes a prompt as long as a line and the rules together (about 1,200 characters) and holds to them, and that the text model in use reads pictures and finds a face.
- Prices as read in December 2026: about $0.04 to $0.10 a second at 720p, so a 30 second video costs roughly $1.20 to $3 at the provider.
- What goes on a video has only been run against the simulator; the provider's reference names "overlays" among what its tool does and lists no filter. To try in staging before a customer's video carries a logo or a card:
  - That the tool's FFmpeg has `overlay` and `concat` used this way, and takes a PNG as an input (`joinFilter`).
  - That a still read with the input options `-loop 1 -t 3` gives exactly 3 seconds, and that the per-input `options` (used today only for the music's `-stream_loop`) are taken for an image.
  - That a PNG handed to the provider's storage as a data address is served back at an address the tool reads, with its transparency kept, and that the address's ending (the storage names what it is handed by its own rule) does not stop the tool from reading it as a picture.
  - That the logo's edges are clean over moving video at 720p, and how the card's cut from the last scene looks (a hard cut; no fade is asked for).
  - What a join with two more inputs costs against the 2 cents held, and that nine scenes with a logo and a card (two calls: the tool takes ten inputs) come out as one video.
- A film played by the scroll was tried by hand on real models while making Premiere's sample (2026-12-26): moments drawn from photos, clips between them, and the tool's writing with every picture whole (about 3.5 MB for 9 seconds). The code that asks for them has only been run against the simulator. To try in staging:
  - A whole film from the fill action, on a product whose photos show only its outside: that nothing inside is made up, and that the join between two clips is not seen.
  - The scroll on real phones, an older Android above all: whether moving a film's time stays smooth, and what holding it whole costs in memory.
- Sound has only been run against the simulated models, and the default music and speech models are used as soon as `ai_video` is on. To try in staging before it is switched on for customers:
  - The music model's terms: that music made with it may be used commercially, in customers' ads and stores. The reference says nothing about it; ask the provider in writing.
  - How the speech model's Arabic voices sound in Egyptian Arabic, with scripts written the way the Videographer writes them, and whether 13 characters a second fits a 5 second clip in Arabic and in English.
  - The mix on real files: that the provider's FFmpeg has the filters used (`sidechaincompress` above all; without it the mix must fall back to a fixed lower level), that repeating a short piece of music is not heard, and that the levels are right on a phone (`MIX` in the adapter: music at 0.25, pressed under the voice, a 1.5 second fade).
  - That a music model told to leave voices out does so every time, and never returns a known tune.
  - Sending the joined video up for a change of sound: the size the provider takes and what it costs, with a 45 second video at 720p.
  - What a mix costs: priced by GB-second, not known before it runs. A fixed $0.02 is held for it (`VIDEO_MIX_HOLD_MICRO_USD`).
- What sound adds, with the prices read in December 2026 and the models the adapter names as its own examples (an assumption until staging): a piece of music $0.002 to $0.005 by one model's measured runs (another charges $0.15 a piece), a voiceover of 195 characters about $0.003 to $0.02, and the mix a few cents at most. Beside 15 seconds of clips ($0.60 to $1.50), music adds well under 1% and music with a voice 1% to 5%. In credits that is whatever the credit's value makes it: at one credit per $0.0001, about 6,000 to 15,000 for the clips, 20 to 50 for the music, 30 to 200 for the voice, and up to 200 held for the mix.

## Tests

- What goes on a video: API unit `put-on-rules.spec.ts` (the defaults, a loop, an old storyboard, the length), `picture-marks.spec.ts` (the end card at each shape, the logo's overlay), both media adapters against `media.contract.ts` and the real adapter's spec (`joinFilter`, the two uploads and their removal, more inputs than the tool takes); integration `put-on.int-spec.ts` (logo and end card through the join on the simulators with the calls and the length, one scene, a loop, no logo, an old storyboard); dashboard `on.test.tsx`; e2e `team.spec.ts` in English and Arabic.

- The storyboards the Team chat knows: API unit `task-brief-rules.spec.ts` (said with a plan's line, a chat's campaign and the chat's own video; patterns and never kinds; under its size; its one number read from `PRODUCT_SCENES_MAX` and every quoted word a key the storyboard has; the system texts the same from call to call).
- Sound: API unit `video-sound-rules.spec.ts` (the default, the reader, a script's length, the music's rules, what the Videographer is told and what is read back, a person's sound refused, what is made and kept with the draft), `media-cost-rules.spec.ts` (the holds of music and speech), `task-brief-rules.spec.ts` (a storyboard's sound, an old one), both media adapters against `media.contract.ts` and the real one's own spec (the music, speech and mix requests, the filter graph); API integration `video-sound.int-spec.ts` (music by default end to end, a voiceover with a written and with a typed script, music off, a loop, no model that can be used, music failing, the sound changed alone with no clip made and its charge, a voiceover added later, who may and when, an old storyboard); dashboard `sound.test.tsx` (the rules, the editor, the storyboard's view, the review and the change), templates `store-video.test.tsx`; admin `ai-settings.page.test.tsx`; e2e `team.spec.ts` (the sound in the studio in English and Arabic, changed on the draft, and on the chat's card in both).
- API unit: `video-rules.spec.ts` (also the rules' text and where it is said, the face and photo markers, `splitScenes`, the still's prompt), `plan-rules.spec.ts` (a plan's video), `roles.spec.ts`, `image-processing.spec.ts` (`fitToShape`), `media-cost-rules.spec.ts`, both media adapters against `media.contract.ts`.
- API integration: `videographer.int-spec.ts` (ask, made, approve, changes, the refusals, who may ask, the flag off, a clip failing, pictures gone, a plan's task after the Designer's and from the chat's photos; a face said by the Videographer stops the task with the pictures named and nothing sent to the video model; a product scene with one scene and with three, with and without a scene example, with an image model that takes one picture, its refusals, photos that do not show the product, a still failing with what ran charged, waiting while pictures are off, changes; the rules in what each model was sent), `ai-media.int-spec.ts` (the video itself), `chat.int-spec.ts` (a video as an item of the work: only the chat's pictures, not offered with the switch off, refused while it is off and started when confirmed again; a product scene with every choice, a scene example not sent in the chat left out, one with no scene written dropped).
- Dashboard: `video.page.test.tsx` (the ask and its states, ordering, refusals under their fields, the review; a product scene asked, its bounds and refusals, its review), `proposal-card.test.tsx` in the chat module (a video's every choice on the card and in its edit window), `video-ask.schema.test.ts`, `clip-lines.test.ts`, `draft-video.test.tsx` (a campaign's video, the player's states), `task-rules.test.ts`, `task-notice-rules.test.ts` and `task-toasts.test.tsx` (where a notice leads), `room.page.test.tsx` (the desk opens the studio), `ask-video.dialog.test.tsx` (asked from a place: the shape that suits it, the work followed, the review and approving handed to the place, an ask found again, one approved elsewhere or gone forgotten, a failure run again or discarded, the work not loading, a refused ask, `ai_video` off, Arabic), `video-place-rules.test.ts`, and in the site module `video-ask.test.tsx`, `page-editor.test.tsx` and `video-picker.test.tsx` (the two editors); e2e `team.spec.ts` (ask, review and approve, in English and Arabic; a product scene in English).
- A video in a post: API unit `post-rules.spec.ts` (which posts, which video), `channel-rules.spec.ts` (each channel's limits), both social adapters against `social.contract.ts`, and the real adapter's own spec (the signed upload as a stream, the cover and the options per channel); API integration `post-videos.int-spec.ts` (the right posts carry it, approved after the posts, taken off and put back, sent as a video, each blocker, a refused video, a gone video, who may change it); dashboard `calendar.page.test.tsx` and `coming-up.test.tsx`.

## Code map

<!-- code-map
start: apps/api/src/modules/core/team/domain/video-work.ts
files:
  apps/api/src/modules/core/team/domain/video-*.ts
  apps/api/src/modules/customer/team/features/video/**
  apps/api/test/integration/videographer.int-spec.ts
  apps/api/test/integration/video-sound.int-spec.ts
  apps/dashboard/src/modules/team/features/video/**
  apps/dashboard/src/modules/team/shared/video.service.ts
  apps/dashboard/src/modules/team/shared/use-video-options.ts
  apps/dashboard/src/modules/team/shared/sound-editor.tsx
  apps/dashboard/src/modules/team/shared/draft-sound.tsx
  apps/dashboard/src/modules/team/shared/change-sound.dialog.tsx
  apps/dashboard/src/modules/team/shared/use-change-sound.ts
  apps/dashboard/src/modules/team/shared/draft-video.tsx
  apps/dashboard/src/modules/team/shared/clip-lines.ts
uses:
  core/ai: the video is a media action, held and charged by the media runner, under the flag `ai_video`
  core/files: the pictures a video is made of, and the video made, are the workspace's files
  core/brief: the language of the workspace's content, which a voiceover starts in
  core/flags: `ai_video` turns asking for a video on
  core/accounts: who is a member of the workspace
  core/auth: the signed-in person who asks
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/api/src/modules/core/team/domain/video-work.ts`. Asking the Videographer for a video (docs/features/videos.md): a storyboard of scenes, each one clip, either a picture of the workspace brought to life or a product scene, drawn from photos of the product and then moving, mixed freely.

**`apps/api/src/modules/core/team/domain/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `video-rules.ts` | The rules of the Videographer's work (docs/features/videos.md): what an ask for a video needs, the shapes a video is made in, how long a clip is, what the role is told about its answer and how that answer is split into one line of movement per picture. |  |
| `video-shots.ts` | The shots a scene of a video can be made as (docs/features/videos.md, One-shot videos): each is one unbroken shot with one idea, chosen by its name and sent to the models in the same words every time. |  |
| `video-sound-rules.ts` | The sound of a video (docs/features/videos.md, Sound; decided 2026-12-25, the owner): light instrumental music, on by default, and a voiceover, off by default. |  |
| `video-work.dto.ts` | What the Videographer's studio routes take and answer (docs/features/videos.md). The task itself is answered as any task's work (`TaskWorkDto`). |  |
| `video-work.ts` | Asking the Videographer for a video (docs/features/videos.md): a storyboard of scenes, each one clip, either a picture of the workspace brought to life or a product scene, drawn from photos of the product and then moving, mixed freely. | `CampaignTask` |

**`apps/api/src/modules/customer/team/features/`**

| File | What it is for |
| --- | --- |
| `video/video.controller.ts` | Asking the Videographer for a video (docs/features/videos.md): a storyboard of scenes, each a picture of the workspace brought to life or a product scene drawn from photos of the product; asked by a person from the video studio or from a store's editor. |

**`apps/dashboard/src/modules/team/features/`**

| File | What it is for |
| --- | --- |
| `video/ask-video.dialog.tsx` | Asking the Videographer from the place a video is for (videos.md, On the store): a template's video setting or a custom page's video block. |
| `video/use-video-ask.ts` | Asking the Videographer for a video (videos.md, The ask): what a video can be asked with now (how long a clip is, the shapes, how many photos of a product a scene takes), the storyboard the person builds, why it cannot be asked as it is, and sending it. |
| `video/use-video-place.ts` | The video asked for one place (videos.md, On the store): a template's video setting, or a custom page's video block. |
| `video/video-ask.schema.ts` | The rules of asking the Videographer for a video (videos.md, The ask): a storyboard, as the API takes it (`AskVideoDto`). |
| `video/video-ask.tsx` | Asking the Videographer for a video (videos.md, The ask), as a form that stands on the studio's page or in a window opened from an editor: a storyboard. |
| `video/video-place-rules.ts` | A video asked from the place it is for (videos.md, On the store): which ask a place is waiting on, remembered in this browser's tab, and what that place says about it meanwhile. |
| `video/video.page.tsx` | The video studio (videos.md, Pages): the Videographer's own page, where it is asked for a short video made from pictures of the business, with every video it was asked for under it, a campaign's included. |

**`apps/dashboard/src/modules/team/shared/`**

| File | What it is for |
| --- | --- |
| `change-sound.dialog.tsx` | Changing the sound of a video in review (videos.md, Sound): its music and its voiceover, edited as in its storyboard, then made again on the video as it is. |
| `clip-lines.ts` | A video draft's text read into its lines (videos.md, Making it): the Videographer's draft is one line of movement per picture, each under a `### Clip n` heading, as the API writes it (`joinClips` in video-rules.ts); or, for a product scene, each scene under a `### Scene n` heading with its `Still:` (what the opening picture was drawn from) and its `Movement:` (`joinScenes`). |
| `draft-sound.tsx` | The sound a video was made with, where it is reviewed (videos.md, Sound): its music and the mood it was made in, its voiceover with the words it says. |
| `draft-video.tsx` | A video the Videographer made, as it is reviewed (videos.md, Review): a player in the video's shape with its poster, and the file as a download. |
| `sound-editor.tsx` | A video's sound, edited (videos.md, Sound): light music, on unless switched off, with its mood in a line; and a voiceover, off unless switched on, with its language, its voice and its script. |
| `use-change-sound.ts` | Changing the sound of a video in review (videos.md, Sound): the sound as its storyboard has it, edited, and sent to be made again on the video as it is. |
| `use-video-options.ts` | What a video can be asked with now, for a place that edits a storyboard without asking for the video itself (a plan's line, a chat's card): which sound can be made, the voices, how long a script may be. |
| `video.service.ts` | API calls for asking the Videographer (videos.md): what a video can be asked with now, and the ask itself. |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/accounts` | who is a member of the workspace | `CurrentMember`, `Membership`, `WorkspaceAccess` |
| `core/ai` | the video is a media action, held and charged by the media runner, under the flag `ai_video` | `AiRunner`, `MediaRunner`, `SoundMade`, `WRITES_NO_WORDS` |
| `core/auth` | the signed-in person who asks | `AuthenticatedUser`, `CurrentUser` |
| `core/brief` | the language of the workspace's content, which a voiceover starts in | `Briefs` |
| `core/files` | the pictures a video is made of, and the video made, are the workspace's files | `Files` |
| `core/flags` | `ai_video` turns asking for a video on | `FeatureFlags` |

**Tests**

- `apps/api/src/modules/core/team/domain/video-rules.spec.ts`
- `apps/api/src/modules/core/team/domain/video-shots.spec.ts`
- `apps/api/src/modules/core/team/domain/video-sound-rules.spec.ts`
- `apps/api/test/integration/video-sound.int-spec.ts`
- `apps/api/test/integration/videographer.int-spec.ts`
- `apps/dashboard/src/modules/team/features/video/ask-video.dialog.test.tsx`
- `apps/dashboard/src/modules/team/features/video/video-ask.schema.test.ts`
- `apps/dashboard/src/modules/team/features/video/video-place-rules.test.ts`
- `apps/dashboard/src/modules/team/features/video/video.page.test.tsx`
<!-- /code-map -->
