<!-- Source: https://runware.ai/docs/models-api/llms-full.txt, copied 2026-12-13. Unedited vendor documentation. -->

# Documentation

This file contains the Models API documentation in Markdown for LLM consumption.

---

## One API for image, video, audio, 3D, and text

- **URL:** https://runware.ai/docs/models-api/introduction
- **Description:** Hundreds of models on Runware are addressable by their model identifier and reachable through a single call.

## Introduction

Runware exposes a **single endpoint** for image, video, audio, 3D, and text generation. Models are addressed by their **model identifier**, and the same request shape works across every modality.

## One shape, every modality

**Image Request**:

```json
{
  "taskType": "imageInference",
  "taskUUID": "a770f077-f413-47de-9dac-be0b26a35da6",
  "model": "bfl:flux@3-image-klein",
  "positivePrompt": "A golden retriever on a park bench, cinematic lighting",
  "width": 1024,
  "height": 1024
}
```

**Video Request**:

```json
{
  "taskType": "videoInference",
  "taskUUID": "a770f077-f413-47de-9dac-be0b26a35da6",
  "model": "minimax:h3@max-turbo",
  "positivePrompt": "Ocean waves crashing on a beach at sunset",
  "width": 1344,
  "height": 768,
  "duration": 8
}
```

**Audio Request**:

```json
{
  "taskType": "audioInference",
  "taskUUID": "a770f077-f413-47de-9dac-be0b26a35da6",
  "model": "fishaudio:s2.1@pro",
  "speech": {
    "text": "Welcome to Runware."
  }
}
```

**3D Request**:

```json
{
  "taskType": "3dInference",
  "taskUUID": "a770f077-f413-47de-9dac-be0b26a35da6",
  "model": "tripo:v3.1@0",
  "positivePrompt": "A vintage Polaroid camera, detailed mesh"
}
```

**Text Request**:

```json
{
  "taskType": "textInference",
  "taskUUID": "a770f077-f413-47de-9dac-be0b26a35da6",
  "model": "anthropic:claude@opus-4.8",
  "messages": [
    { "role": "user", "content": "Write a haiku about the ocean." }
  ]
}
```

**Image Response**:

```json
{
  "taskType": "imageInference",
  "taskUUID": "a770f077-f413-47de-9dac-be0b26a35da6",
  "imageUUID": "77da2d99-a6d3-44d9-b8c0-ae9fb06b6200",
  "imageURL": "https://im.runware.ai/image/os/a14d18/ws/2/ii/77da2d99-a6d3-44d9-b8c0-ae9fb06b6200.jpg",
  "cost": 0.0024
}
```

**Video Response**:

```json
{
  "taskType": "videoInference",
  "taskUUID": "a770f077-f413-47de-9dac-be0b26a35da6",
  "videoUUID": "b7db282d-2943-4f12-992f-77df3ad3ec71",
  "videoURL": "https://vm.runware.ai/video/os/a14d18/ws/2/vi/b7db282d-2943-4f12-992f-77df3ad3ec71.mp4",
  "cost": 0.32
}
```

**Audio Response**:

```json
{
  "taskType": "audioInference",
  "taskUUID": "a770f077-f413-47de-9dac-be0b26a35da6",
  "audioUUID": "f1e2d3c4-b5a6-7890-1234-567890abcdef",
  "audioURL": "https://am.runware.ai/audio/os/a14d18/ws/2/ai/f1e2d3c4-b5a6-7890-1234-567890abcdef.mp3",
  "cost": 0.0003
}
```

**3D Response**:

```json
{
  "taskType": "3dInference",
  "taskUUID": "a770f077-f413-47de-9dac-be0b26a35da6",
  "outputs": {
    "files": [
      {
        "uuid": "8c2e6d99-7404-43e6-a8f0-7a3b8d8d9f0c",
        "url": "https://im.runware.ai/image/os/a14d18/ws/5/ii/8c2e6d99-7404-43e6-a8f0-7a3b8d8d9f0c.glb"
      }
    ]
  },
  "cost": 0.3
}
```

**Text Response**:

```json
{
  "taskType": "textInference",
  "taskUUID": "a770f077-f413-47de-9dac-be0b26a35da6",
  "text": "Ocean breathes the dawn\nWaves whisper their endless songs\nMoon hangs silent watch",
  "finishReason": "stop",
  "cost": 0.0005
}
```

**438 hosted models**. Plus thousands of community and user-uploaded models that run on any of our supported architectures.

[Browse all models](https://runware.ai/docs/models)

## Getting started

[Sign up](https://runware.ai/signup) for a Runware account and create a key on the [API Keys](https://runware.ai/api-keys) page. Three steps take you from there to your first image.

### Install an SDK

**TypeScript**:

```bash
npm install @runware/sdk
```

**Python**:

```bash
pip install runware-sdk
```

With cURL there is nothing to install. The cURL example reads the URL out of the response with [jq](https://jqlang.org).

### Set your API key

```bash
export RUNWARE_API_KEY="your-api-key"
```

### Generate an image

**TypeScript**:

```typescript
import { createClient } from '@runware/sdk'

const client = await createClient({
  apiKey: process.env.RUNWARE_API_KEY!,
  transport: 'rest',
})

const [image] = await client.run({
  taskType: 'imageInference',
  model: 'bfl:flux@3-image-klein',
  positivePrompt: 'A golden retriever on a park bench, cinematic lighting',
  width: 1024,
  height: 1024,
  deliveryMethod: 'sync',
})

console.log(image?.imageURL)
```

**Python**:

```python
import asyncio

from runware import Runware

async def main():
    async with Runware(transport="rest") as client:
        images = await client.run({
            "taskType": "imageInference",
            "model": "bfl:flux@3-image-klein",
            "positivePrompt": "A golden retriever on a park bench, cinematic lighting",
            "width": 1024,
            "height": 1024,
            "deliveryMethod": "sync",
        })
        print(images[0]["imageURL"])

asyncio.run(main())
```

**cURL**:

```bash
curl https://api.runware.ai/v1 \
  -H "Authorization: Bearer $RUNWARE_API_KEY" \
  -H "Content-Type: application/json" \
  -d '[
    {
      "taskType": "imageInference",
      "taskUUID": "a770f077-f413-47de-9dac-be0b26a35da6",
      "model": "bfl:flux@3-image-klein",
      "positivePrompt": "A golden retriever on a park bench, cinematic lighting",
      "width": 1024,
      "height": 1024
    }
  ]' | jq -r '.data[0].imageURL'
```

Each one prints the URL of the generated image. From here, browse [Models](https://runware.ai/docs/models) for the right one for your use case, and read [Authentication](https://runware.ai/docs/models-api/authentication.md) for how the key travels over REST and WebSockets.

A key in browser code is public to anyone who opens the page, so **a web app calls Runware from its own server**. In Next.js that server code is a [Route Handler](https://runware.ai/docs/tools/typescript.md#web-apps).

> [!NOTE]
> The [TypeScript SDK](https://runware.ai/docs/tools/typescript.md) and [Python SDK](https://runware.ai/docs/tools/python.md) wrap the REST and WebSocket transports. With `validate` turned on, which is off by default, they also check each request against the model's [JSON Schema](https://runware.ai/docs/models-api/model-schemas.md) before sending it. For AI agents, see the [MCP integration](https://runware.ai/docs/tools/mcp.md) and [Skills](https://runware.ai/docs/tools/skills.md).

## Core API concepts

### Task-based architecture

Every Runware request is a **task**. Each task is processed independently, so you can send one task or batch many in a single call. Long-running tasks (video, large images) run asynchronously and deliver results as they complete.

### Anatomy of a request

Hover any field below to see what it does. The same shape applies to every task type on Runware.

```json
[
  {
    "taskType": "imageInference",
    "taskUUID": "a770f077-f413-47de-9dac-be0b26a35da6",
    "model": "bfl:flux@3-image-klein",
    "positivePrompt": "A golden retriever on a park bench",
    "width": 1024,
    "height": 1024
  }
]
```

1. **Array of tasks** — Every request is an array. Send one task or batch many in a single call.
2. **Task object** — Each item in the array is one task. The same object shape works for image, video, audio, 3D, and text.
3. **Task type** — Picks the operation. `imageInference`, `videoInference`, `audioInference`, `3dInference`, `textInference`, plus utilities.
4. **Task UUID** — A UUID v4 you generate. Used to match the response and to trace the task in your dashboard.
5. **Model** — Address any model on the platform by its model identifier: `creator:family@version`.

### Image inputs

An image goes into a request as a URL, a UUID (a previous generation's, or one uploaded via [Media Storage](https://runware.ai/docs/models-api/media-storage.md)), a data URI or a base64 string. Every image input takes **JPEG, PNG, WebP, AVIF, HEIC, HEIF and TIFF**. The last four are converted to JPEG when they arrive, which drops any transparency they carry. Some models want a mask as a PNG, and their page says so.

### Common response structure

Every response echoes `taskType` and `taskUUID` from the request, and adds the modality-specific output: `imageURL`, `videoURL`, `audioURL`, mesh files for 3D, or `text` for LLMs. Set **`includeCost: true`** on the request to get a `cost` field back.

When a task produces multiple results, each completes independently and arrives in its own message. Output URLs are retained for **7 days** by default, or 60 seconds under [Zero Data Retention](https://runware.ai/docs/models-api/zero-data-retention.md). Set `ttl` on the request, in seconds, to change the retention. **The URLs need no API key**, so anyone who has one can open the file until it expires. To get an image or audio file in the response instead, set `outputType` to `base64Data` or `dataURI`. Video and 3D always come back as a URL.

```json
{
  "data": [
    {
      "taskType": "imageInference",
      "taskUUID": "a770f077-f413-47de-9dac-be0b26a35da6",
      "imageUUID": "77da2d99-a6d3-44d9-b8c0-ae9fb06b6200",
      "imageURL": "https://im.runware.ai/image/os/a14d18/ws/2/ii/a770f077-f413-47de-9dac-be0b26a35da6.jpg",
      "cost": 0.0013
    },
    {
      "taskType": "videoInference",
      "taskUUID": "b880f077-e514-58ef-0ebd-ce1c37b46eb7",
      "videoUUID": "b7db282d-2943-4f12-992f-77df3ad3ec71",
      "videoURL": "https://vm.runware.ai/video/os/a14d18/ws/2/vi/b7db282d-2943-4f12-992f-77df3ad3ec71.mp4",
      "cost": 0.18
    }
  ]
}
```

---

## Connection & Authentication

- **URL:** https://runware.ai/docs/models-api/authentication
- **Description:** Learn how to connect and authenticate with the Runware API using HTTP REST or WebSockets.

## Introduction

Every request to the Runware API authenticates with **an API key unique to your account**. You can create a separate key per project or environment, describe it, and **revoke it at any time**. When a key leaks, [delete it and create a new one](https://runware.ai/docs/models-api/accounts.md#leaked-keys). Keys belong to a workspace and its whole team, and [Accounts](https://runware.ai/docs/models-api/accounts.md#api-keys) covers who can manage them.

Sign up on [Runware](https://runware.ai/signup) and open the **API Keys** page, then click Create Key and fill in the details.

## HTTP (REST)

We recommend using [WebSockets](https://runware.ai/docs/models-api/authentication#websockets) for a more efficient and faster connection. However, if you prefer to use a **simpler connection** and don't need to keep it open, you can use HTTP REST API.

The URL for the API is **`https://api.runware.ai/v1`**. All requests must be made using the `POST` method and the `Content-Type` header must be set to `application/json`.

The payload for each request is a **JSON array with one or more objects**. Each object represents a task to be executed by the API.

There are two ways in: **the authentication object as the first element of the array**, or the `Authorization` header with `Bearer <API_KEY>`.

**Payload Auth**:

```bash
curl --location 'https://api.runware.ai/v1' \
     --header 'Content-Type: application/json' \
     --data-raw '[
       {
         "taskType": "authentication",
         "apiKey": "<API_KEY>"
       },
       {
         "taskType": "imageInference",
         "taskUUID": "39d7207a-87ef-4c93-8082-1431f9c1dc97",
         "positivePrompt": "a cat",
         "width": 512,
         "height": 512,
         "model": "bfl:flux@3-image-klein",
         "numberResults": 1
       }
     ]'
```

**Header Auth**:

```bash
curl --location 'https://api.runware.ai/v1' \
     --header 'Content-Type: application/json' \
     --header 'Authorization: Bearer <API_KEY>' \
     --data-raw '[
       {
         "taskType": "imageInference",
         "taskUUID": "39d7207a-87ef-4c93-8082-1431f9c1dc97",
         "positivePrompt": "a cat",
         "width": 512,
         "height": 512,
         "model": "bfl:flux@3-image-klein",
         "numberResults": 1
       }
     ]'
```

The API returns a JSON object with a `data` array holding every response object. **Each one includes the `taskType` and the `taskUUID` of the request it responds to**, alongside whatever else the task produced.

```json
{
  "data": [
    {
      "taskType": "imageInference",
      "taskUUID": "39d7207a-87ef-4c93-8082-1431f9c1dc97",
      "imageUUID": "b7db282d-2943-4f12-992f-77df3ad3ec71",
      "imageURL": "https://im.runware.ai/image/os/a14d18/ws/2/ii/b7db282d-2943-4f12-992f-77df3ad3ec71.jpg"
    }
  ]
}
```

**A failed task comes back in `errors`**, with the message, and `data` holds only the tasks that succeeded, so it is empty when every task failed. A request with several tasks can return both, as [Errors](https://runware.ai/docs/models-api/errors.md) explains.

## WebSockets

We support WebSocket connections as they are **more efficient, faster, and less resource intensive**. We have made our WebSocket connections easy to work with, as each response contains the request ID. So it's possible to easily match **request → response**.

The API uses a bidirectional protocol that encodes all messages as **JSON objects**.

You can connect through **one of the SDKs** ([TypeScript](https://runware.ai/docs/tools/typescript.md), [Python](https://runware.ai/docs/tools/python.md)) or by hand.

If you prefer to connect manually (to use another language/technology), the endpoint URL is **`wss://ws-api.runware.ai/v1`**.

### New connections

#### Request

WebSocket connections are point-to-point, so **there's no need for each request to contain an authentication header**.

Instead, the first request **must always** be an authentication request that includes the API key. This way we can identify which subsequent requests are arriving from the same user.

```json
[
  {
    "taskType": "authentication",
    "apiKey": "<API_KEY>"
  }
]
```

#### Response

The authentication request returns a `connectionSessionUUID`, which **identifies this connection**.

```json
{
  "data": [
    {
      "taskType": "authentication",
      "connectionSessionUUID": "f40c2aeb-f8a7-4af7-a1ab-7594c9bf778f"
    }
  ]
}
```

In case of error you will receive an object with the error message.

```json
{
  "errors": [
    {
      "code": "invalidApiKey",
      "message": "Invalid API key. Get one at https://runware.ai/signup",
      "parameter": "apiKey",
      "type": "string",
      "taskType": "authentication"
    }
  ]
}
```

### Keeping connection alive

The WebSocket connection is kept open for 120 seconds **from the last message exchanged**. If you **don't send any messages for 120 seconds**, the connection will be closed automatically.

To keep the connection going, you can send a `ping` message when needed, to which we will reply with a `pong`.

#### Request

Send a ping task to signal that the connection is still active:

```json
[
  {
    "taskType": "ping",
    "ping": true
  }
]
```

#### Response

The server will respond confirming the connection is alive:

```json
{
  "data": [
    {
      "taskType": "ping",
      "pong": true
    }
  ]
}
```

### Dropped connections

**A result is delivered only on the connection that sent its task.** If the connection drops while a task is running, the task keeps running and is billed, but its result does not arrive on a new connection. Sending the task again runs and bills it a second time.

To get the result back, **look the task up by its `taskUUID`** with [Task Details](https://runware.ai/docs/models-api/task-details.md). Once the task has finished, it returns the request and the result, with its cost.

```json
[
  {
    "taskType": "getTaskDetails",
    "taskUUID": "a770f077-f413-47de-9dac-be0b26a35da6"
  }
]
```

**The SDKs reconnect on their own.** A sync task that was waiting for its result when the connection dropped fails with `connectionLost`, because it may already have run. Look it up with the SDK's task details method before you send it again.

---

## Accounts

- **URL:** https://runware.ai/docs/models-api/accounts
- **Description:** Workspaces, team roles, sign-in and two-factor authentication, API keys, balances and auto top-up, and what happens to inactive accounts on Runware.

## Introduction

You sign in to Runware with **your own account**, and what you build belongs to a **workspace**: its API keys, its team, its balances and its invoices. Signing up creates your first workspace. You can create more, join the ones you are invited to, and switch between them from the workspace menu in the [Dashboard](https://runware.ai/dashboard).

The API calls a workspace an **organization**. [Account Management](https://runware.ai/docs/models-api/account-management.md) reads its details, team, keys and usage over the API.

## Workspaces

Each workspace has a **workspace ID**, which you choose when you sign up. A workspace you create later has none until you set it in the workspace settings. It takes lowercase letters only, up to 45 of them, and **it can be set only once**, so changing it afterwards takes a request to support.

**Models you upload carry the workspace ID in their identifier.** Every model on Runware is called by an identifier of the form `provider:model@version`, and for a model you upload the provider is your workspace ID. A model uploaded from the workspace `myorg` is called `myorg:42@1` in your requests. [Model Upload](https://runware.ai/docs/models-api/model-upload.md) covers how to upload one.

The **workspace name appears on your invoices** and receipts, and you can change it at any time in the workspace settings.

**Deleting a workspace removes it for good**, with its details, its team, its billing history and its API access.

## Team and roles

You **invite people by email**, several at once if you separate the addresses with commas, and each invite carries the role the person joins with. An invite expires on the date the Team page shows next to it, and an expired or declined invite can be sent again. Any member can leave a workspace from the same page.

**Each member has one role**, which decides what they can do in the workspace:

| Capability | Owner | Admin | Developer |
| --- | --- | --- | --- |
| API generation and Playground | ✓ | ✓ | ✓ |
| Manage Playground workflows | ✓ | ✓ | ✓ |
| Create and manage API keys | ✓ | ✓ |  |
| View API logs and usage analytics | ✓ | ✓ |  |
| Manage billing and payment methods | ✓ | ✓ |  |
| Invite and remove team members | ✓ | ✓ |  |
| Assign Admin and Developer roles | ✓ | ✓ |  |
| Assign Owner role | ✓ |  |  |
| Delete workspace | ✓ |  |  |

An Admin **cannot change their own role or an Owner's**. To hand a workspace over, an Owner gives the Owner role to another member.

## Sign-in and security

You sign in with **email and password, Google, GitHub or Enterprise SSO**. A password needs at least 8 characters, with an uppercase letter, a lowercase letter, a number and a symbol.

**Two-factor authentication** takes an authenticator app, such as Google Authenticator or 1Password, or SMS to a US phone number. You can enroll both and pick the primary one. Enrolling the first method gives you **10 backup codes, shown once**, and generating a new set makes the old codes stop working.

An Owner can **require two-factor authentication for the whole workspace** with Enforce MFA in the workspace settings. Members without it lose access to that workspace until they enroll, and their account settings stay open so they can.

**Enterprise SSO is set up with our team**, so [contact sales](https://runware.ai/contact-sales) to turn it on for your company. Members then sign in with the company domain, invites go only to addresses on that domain, and the identity provider manages passwords and two-factor authentication.

## API keys

**API keys belong to a workspace**, and you create them on its API Keys page with a name and an optional description. The full key is **shown only once**, when you create it, so store it before closing the dialog. [Authentication](https://runware.ai/docs/models-api/authentication.md) shows how to send it.

Each key can be **disabled and enabled again**, renamed, or deleted. Deleting a key is permanent, and a request with a deleted key fails with `invalidApiKey`.

### Leaked keys

**Delete the key as soon as you know it is exposed**, on the API Keys page. Requests with it then fail with `invalidApiKey`. Create a new key, put it wherever the old one was used, and check the API logs in the dashboard for requests you did not send. A disabled key can be enabled again, so delete a leaked one rather than disabling it.

## Balances

A workspace has a **Models API balance** for image, video, audio and language model requests. A workspace with Serverless access also has a **Serverless balance** for its GPU workers, described in [Serverless credit](https://runware.ai/docs/serverless/pricing.md#serverless-credit). You add funds to each balance on its own, from $20, and both are charged to the same payment methods and invoiced under the same billing details.

**Auto top-up** adds a set amount when a balance falls below a threshold, charged to your default card. The amount starts at $20, and the threshold goes from 10% of that amount up to all of it. On the Models API balance the threshold is optional and defaults to 10%. Each balance has its own auto top-up.

The Models API balance also takes a **monthly auto top-up limit**, from $20, which stops auto top-ups once they have added that much in a month. Its **low balance alert** emails you when the balance drops below 10% of your last top-up.

**Invoices and adjustments** sit in the billing settings: every payment, with its status, and the credits and refunds applied to the workspace.

## Inactive accounts

After 6 months with no activity, **a workspace loses its API keys** and auto top-up is turned off on its balances. Activity is a billed request, a sign-in by any member, a payment or a credit grant.

A request with a removed key fails with `invalidApiKey`, the same error as a key that never existed. To start again, **create a new key** on the API Keys page and **turn auto top-up back on** in the billing settings.

After 12 months with no activity, **the workspace is locked**, and so are its members, unless they also belong to an active workspace, which becomes their default. The balance stays in the workspace.

Signing in shows that the account is locked. To unlock it, **reset your password** or, if you sign in with Google, GitHub or Enterprise SSO, **sign in again with the same account**. A locked workspace stays locked until its Owner unlocks it.

---

## Model Schemas

- **URL:** https://runware.ai/docs/models-api/model-schemas
- **Description:** One request shape covers every combination of inputs a model accepts. Learn how to build on a model's schema, and how to map it to separate modes.

## Introduction

Models take more kinds of input with every generation. A video model used to do one thing, text to video or image to video. Current ones accept reference images, videos and audio **combined in one request**, and each release adds combinations.

A product that lists each mode as a separate item has no place for those requests. A first frame is image to video and reference images are reference to video, and **a request that has both fits neither item**. It needs an item of its own, and so does every combination a new model adds.

Runware describes a request by its inputs instead, which is **the shape models are converging on**. A model is one item, and you send it the inputs you have in any combination it accepts. Every request goes to the same endpoint, and a combination the model gains later is already covered by the integration you wrote.

That integration is written against **the schema each model publishes**, one JSON document stating which inputs and parameters the model accepts and how they combine. Parameters keep the same name and role across models, so a first frame is always `inputs.frameImages`, whoever made the model, and code that reads one schema reads all of them.

The sections below lay out a request and show how to build on the schema, with [MiniMax H3](https://runware.ai/docs/models/minimax-h3.md) as the example. If you are migrating from a provider that gives each mode its own endpoint, or your product is organized around separate modes and you are keeping them for now, [Working with separate modes](https://runware.ai/docs/models-api/model-schemas#working-with-separate-modes) maps them onto the same schema.

> [!NOTE]
> Hand this page to your agent
> 
> This page is written to be given to a coding agent. Pass it the [Markdown version](https://runware.ai/docs/models-api/model-schemas.md) along with the model you want to integrate, and it has what it needs to do the work: every step reads from a public JSON document and ends in a request it can validate.

## Where the schema lives

The schemas are served as JSON from **two endpoints**.

| Endpoint | What it holds |
| --- | --- |
| `/docs/models/index.json` | Every public model with its id, AIR, status, capabilities and the URL of its schema, and one row per architecture. |
| `/docs/models/<model>/schema.json` | The OpenAPI document for one model. |

Start from the index and follow `schema`.

```bash
curl -s https://runware.ai/docs/models/index.json | jq '.[] | select(.id == "minimax-h3")'
```

```json
{
  "id": "minimax-h3",
  "kind": "model",
  "air": "minimax:h3@0",
  "name": "MiniMax H3",
  "status": "live",
  "capabilities": ["text-to-video", "image-to-video", "video-to-video", "audio-to-video", "edit", "checkpoint", "audio"],
  "schema": "https://runware.ai/docs/models/minimax-h3/schema.json"
}
```

A row with `"kind": "architecture"` stands for every checkpoint of that architecture, the community and uploaded ones included. A request to one of them sends that checkpoint's own AIR as `model` and follows the row's schema.

The document that `schema` points at has everything else an integration reads.

| Location | What it holds |
| --- | --- |
| `info["x-air-id"]` | The value to send as `model`. An architecture's document leaves it out, since each of its checkpoints sends its own AIR. |
| `info["x-status"]` | `live`, `coming-soon` or `deprecated`. A deprecated model also has `x-deactivates-at` and `x-replaced-by`. |
| `info["x-modes"]` | Every combination of inputs the model accepts. |
| `info["x-examples"]` | The URL of the model's published examples, each with the request that produced it. |
| `info["x-pricing"]` | Rates and measured runs. [Pricing](https://runware.ai/docs/models-api/pricing.md) explains the shapes. |
| `components.schemas.RequestBody` | The request, an array of tasks. `items` is the JSON Schema of one task, called the task schema on this page. |
| `components.schemas.ResponseBody` | The response. `properties.data.items` is the JSON Schema of one result. |

## The layers of a request

A task is a flat object with a few nested ones, and nearly every parameter sits in **one of four layers**. The layer tells you how much that parameter varies from one model to the next.

```json
[
  {
    "taskType": "videoInference",
    "taskUUID": "a770f077-f413-47de-9dac-be0b26a35da6",
    "includeCost": true,
    "model": "minimax:h3@0",
    "positivePrompt": "The worker lifts the mature wasabi root smoothly into view.",
    "resolution": "768p",
    "duration": 8,
    "inputs": {
      "frameImages": ["https://assets.runware.ai/assets/inputs/93bc5eb1-8f3d-4c56-9232-06f3da7dce28.jpg"]
    },
    "settings": {
      "promptExpansion": "disabled"
    }
  }
]
```

1. **API** — General to the API and the same on every model. They control delivery and output, such as `deliveryMethod`, `webhookURL`, `outputFormat` and `numberResults`.
2. **Core** — The main parameters, shared across models under the same name, such as `model`, `positivePrompt`, `width`, `height`, `duration` and `seed`. Each model has the ones that apply to it, with its own ranges.
3. **Inputs** — Every asset the model works from, inside `inputs`. Models differ in which media they take, alone or combined.
4. **Settings** — Finer tuning options, inside `settings`. They are specific to a model, a family or a provider, with no single set common to the whole catalog.

A model declares only the parameters it supports, and **anything it does not declare is rejected**. H3 has no `steps` and no `negativePrompt`, so neither appears in its schema and neither can be sent.

## Inputs

Every asset the model works from goes in this object. Each key has **one role across the whole catalog**, so the key alone tells you what the model does with the asset.

| Input | Role |
| --- | --- |
| `referenceImages` | Images that guide the result without fixing any frame, such as a subject or a style. |
| `referenceVideos` | Clips the model takes as a reference for the subject or the motion. |
| `referenceAudios` | Audio the model takes as a reference, such as a voice. |
| `frameImages` | Images pinned to a position on the video timeline. One image is the first frame, two are the first and the last. |
| `image`, `video`, `audio` | The single asset the task operates on: the image to upscale, the video to edit, the audio a video follows. |
| `images`, `videos`, `audios`, `documents` | Several assets read together, mostly attachments for a text model. |
| `seedImage` | The image an image-to-image generation starts from. |
| `maskImage` | The area of the source image to repaint. White is edited and black is preserved. |

Almost every model in the catalog is **described by these inputs alone**, which is what lets one integration cover them all. That consistency never comes at the cost of the developer experience. When a model needs an input of its own, or a different shape for one of these, **its schema defines it**.

Each input **declares its own limits**. H3 takes up to 9 `referenceImages` and up to 2 `frameImages`, both stated as `maxItems` in its schema.

## Building on the schema

The direct integration is **one interface per model**. Each input becomes an upload slot, each core and settings parameter becomes a control, and the schema decides which requests are valid. The API layer stays in your backend, set once for every model.

Every combination the model accepts is available from that one interface. The user fills the slots they need, and **the interface stays the same for every mode**.

### Rules between parameters

Most parameters are valid whatever inputs are sent. H3 has 20 parameters outside `inputs`, and **only three depend on anything else**: `width`, `height` and `resolution`. What ties them to the inputs is a set of rules under `allOf`, at the root of the task schema.

The rules are standard JSON Schema, and nearly all of them take **one of five shapes**.

| Keyword | Meaning | Example |
| --- | --- | --- |
| `dependentRequired` | Parameters that travel together. | `width` requires `height`, and `height` requires `width`. |
| `not` | Parameters that cannot be sent together. | `resolution` with `width` or `height`. |
| `if` / `then` | One parameter being present requires, forbids or narrows another. | With `frameImages`, `width` and `height` are forbidden. |
| `if` / `then` / `else` | The same, with a second rule for when the condition is not met. | With `frameImages`, `width` and `height` are forbidden. Without it, both are required. |
| `oneOf` | A closed list of alternatives. | The `width` and `height` pairs the model accepts. |

This is the H3 rule that removes the size parameters once a frame is sent.

```json
{
  "if": {
    "properties": { "inputs": { "required": ["frameImages"] } },
    "required": ["inputs"]
  },
  "then": {
    "not": {
      "anyOf": [{ "required": ["width"] }, { "required": ["height"] }]
    }
  }
}
```

The condition is **a presence check**. `if` matches when `inputs.frameImages` is sent, and `then` rejects the request if `width` or `height` came with it. With a frame, the output takes its aspect ratio from the image and `resolution` sets its size.

### Dimensions

Many models accept **a closed list of width and height pairs** instead of any size. The list is a `oneOf`, and each entry has a `title` you can show as a label. This is the start of the H3 list.

```json
{
  "oneOf": [
    { "title": "768p (~16:9)", "properties": { "width": { "const": 1344 }, "height": { "const": 768 } } },
    { "title": "768p (4:3)", "properties": { "width": { "const": 1024 }, "height": { "const": 768 } } },
    { "title": "768p (1:1)", "properties": { "width": { "const": 768 }, "height": { "const": 768 } } }
  ]
}
```

A size outside the list is rejected, and on H3 that includes `1920 × 1080`.

### Limits on the media you send

JSON Schema can check that `referenceVideos` is a list of URLs. It cannot check how long each clip runs. **Limits that depend on the file itself** are in `x-constraints`, at the root of the schema.

```json
[
  {
    "operation": "duration",
    "parameters": ["inputs.referenceVideos", "inputs.referenceAudios"],
    "minimum": 2,
    "maximum": 15,
    "scope": "each"
  },
  {
    "operation": "duration",
    "parameters": ["inputs.referenceVideos", "inputs.referenceAudios"],
    "maximum": 15
  }
]
```

On H3 each reference clip runs between 2 and 15 seconds, and the clips of one request add up to 15 seconds at most. Every entry is built from **the same fields**.

| Field | Meaning |
| --- | --- |
| `operation` | What is measured. One of the operations listed below. |
| `parameters` | The parameters the limit applies to, as paths. `inputs.referenceVideos` bounds a file, and `width` with `height` bounds the output size. |
| `minimum`, `maximum` | The bounds, in the unit of the operation. |
| `allowed` | A closed list of accepted values, used in place of the bounds. |
| `scope` | `each` bounds every file on its own. Without it, the entry bounds all the listed files together. |
| `when` | Makes the entry conditional. It applies only when every parameter in `present` is sent and every parameter in `absent` is left out. |

`operation` takes **one of these values**.

| Operation | What it measures | Unit |
| --- | --- | --- |
| `width` | Width of the output or of an input file | pixels |
| `height` | Height of the output or of an input file | pixels |
| `longSide` | Larger of width and height, of the output or of an input file | pixels |
| `shortSide` | Smaller of width and height, of the output or of an input file | pixels |
| `area` | Pixel count, width times height | pixels |
| `ratio` | Width divided by height | none |
| `duration` | Length of a video or audio file | seconds |
| `frameRate` | Frame rate of a video | frames per second |
| `frameCount` | Frames in a video | count |
| `pageCount` | Pages in a document | count |
| `fileCount` | Files across the listed inputs | count |
| `fileFormat` | Accepted file types, listed in `allowed` | none |
| `fileSize` | Size of a file | bytes |
| `archiveUnzippedSize` | Size of an archive once unpacked | bytes |
| `archiveFileCount` | Files inside an archive | count |
| `archiveImageCount` | Valid images inside an archive | count |

A JSON Schema validator skips `x-constraints`, so a request can pass validation and still break one of these limits. **Check them in your own code** before uploading a file.

### Validating a request

A JSON Schema validator **applies every rule at once**, so an interface can check a request as the user fills it in and before anything is sent.

```javascript
import Ajv from 'ajv/dist/2020.js'

const response = await fetch('https://runware.ai/docs/models/minimax-h3/schema.json')
const document = await response.json()
const task = document.components.schemas.RequestBody.items

const compile = (schema) => new Ajv({ strict: false, validateFormats: false }).compile(schema)
const validate = compile(task)

const base = {
  taskType: 'videoInference',
  taskUUID: crypto.randomUUID(),
  model: 'minimax:h3@0',
  positivePrompt: 'The worker lifts the mature wasabi root smoothly into view.',
}

const firstFrame = {
  frameImages: ['https://assets.runware.ai/assets/inputs/93bc5eb1-8f3d-4c56-9232-06f3da7dce28.jpg'],
}

validate({ ...base, width: 1344, height: 768 })                      // true
validate({ ...base, resolution: '768p', inputs: firstFrame })        // true
validate({ ...base, width: 1344, height: 768, inputs: firstFrame })  // false
```

One schema accepts the request with a frame and the request without one, and rejects the size parameters that do not fit the inputs sent. The rejected call reports `schemaPath`, **the location of the rule that failed**. Here it is `#/allOf/3/then/not`, the fourth rule of the task. An interface can use it to disable the control, and an agent can read the rule and correct the payload.

> [!NOTE]
> Use a validator, not a parser of your own
> 
> The rules can be read by hand, but a parser has to be taught every shape a rule can take, and it breaks the day a model uses one it has never seen. A validator already implements the whole standard, so it stays right for every model, including the ones released later.

A few models tie one value to another, so validate the final request with every value in place. A model can offer durations of 5, 8 and 10 seconds and sizes up to 1080p, and still take **5 or 8 seconds only** at 1080p.

The [TypeScript](https://runware.ai/docs/tools/typescript.md) and [Python](https://runware.ai/docs/tools/python.md) SDKs run this validation for you, on every request, before it leaves your machine.

### Published examples

Every model also publishes examples, each with **the request that produced it**. `info["x-examples"]` links to them, and they are there when you would rather adapt a request that ran than write one from an empty object.

The published requests leave out `taskUUID`, so add one before sending.

## Working with separate modes

Some products list text to video and image to video as separate items. That layout comes from models that did one thing each, and it maps onto the same schema: **each item is one combination of inputs** of the same model. This section is for anyone migrating from a provider with one endpoint per mode, and for a product that has that layout and keeps it for now.

### The modes of a model

`info["x-modes"]` lists **every valid combination** of inputs. The list is shortened here.

```bash
curl -s https://runware.ai/docs/models/minimax-h3/schema.json | jq '.info["x-modes"]'
```

```json
[
  { "id": "text", "inputs": [] },
  { "id": "reference-images", "inputs": ["referenceImages"] },
  { "id": "first-frame", "inputs": ["frameImages"], "frames": ["first"] },
  { "id": "first-last-frames", "inputs": ["frameImages"], "frames": ["first", "last"] },
  { "id": "reference-videos", "inputs": ["referenceVideos"] },
  { "id": "reference-images+reference-videos", "inputs": ["referenceImages", "referenceVideos"] }
]
```

| Field | Meaning |
| --- | --- |
| `id` | The inputs of the mode in kebab case, joined with `+`. `text` means no inputs at all. |
| `inputs` | The keys of `inputs` that the mode sends. |
| `frames` | Present on frame modes with fixed positions. The positions `frameImages` fills, so one input yields `first-frame` and `first-last-frames`. |
| `frameCount` | Present on `multiple-frames`, the mode for three or more frames at positions you choose. It gives the `minimum` and `maximum` number of images. |
| `values` | Present when a field inside an input changes what the input combines with. It names that field and the value the mode needs, and the `id` includes the value after a colon, as in `reference-videos:extend`. |

The list already applies the rules between inputs. H3 has no mode that mixes `frameImages` with a reference input, and no `reference-audios` mode on its own, because an audio reference **needs an image or video reference** next to it. A combination missing from the list is one the model rejects.

### Choosing which modes to expose

Every entry is a valid request, so the full list is the whole menu. **One item per mode** is the predictable choice: each item maps to one `id` and shows exactly the inputs it sends.

For fewer items, keep the modes whose inputs are **not contained in a larger one**, and treat their inputs as optional.

```javascript
const modes = document.info['x-modes']

const widest = modes.filter((mode) => (
  !modes.some((other) => (
    other.inputs.length > mode.inputs.length
    && mode.inputs.every((input) => (other.inputs.includes(input)))
  ))
))
```

On H3 that leaves three: `first-frame`, `first-last-frames`, and `reference-images+reference-videos+reference-audios`.

> [!WARNING]
> A narrower mode can accept parameters the wider one rejects. H3 takes `width` and `height` in `text` mode and forbids them once `frameImages` is present, so an item that folds `text` into `first-frame` has to switch its size controls when the frame is left empty.

The list keeps growing as models accept more combinations, and each new one is another item to add. The interface described in [Building on the schema](https://runware.ai/docs/models-api/model-schemas#building-on-the-schema) **takes them all and stays the same**.

### Parameters of a mode

Most of the schema is the same in every mode. **A few parameters are ruled out**, and those few are all that separates one mode from the next.

| Group | Which parameters | How they behave |
| --- | --- | --- |
| **Inputs** | The keys listed in `inputs` on the `x-modes` entry. | Exactly those, and no other input. |
| **Parameters that change** | The ones named in a rule of the schema. Usually the size parameters. | Allowed, required or forbidden depending on the mode. |
| **Everything else** | The rest of the schema. | The same in every mode. |

On H3 the three parameters named in a rule are **the only difference between its nine modes**.

| Modes of H3 | Size parameters |
| --- | --- |
| `text` | `width` and `height` |
| `first-frame`, `first-last-frames` | `resolution` |
| Every mode with a reference input | `resolution`, or `width` and `height` |

Many models have no rule at all, and each of their modes takes the full schema. For the rest, collecting the names that appear under `allOf` gives **the short list to resolve**. Not every name on it changes with the mode, and the test in the next section settles which ones do.

The snippets in this section reuse `document`, `task`, `compile`, `base` and `firstFrame` from [Validating a request](https://runware.ai/docs/models-api/model-schemas#validating-a-request).

```javascript
const ruleNames = (node, names = new Set()) => {
  if (Array.isArray(node)) {
    node.forEach((item) => ruleNames(item, names))
  } else if (node && typeof node === 'object') {
    for (const name of node.required ?? []) { names.add(name) }
    for (const name of Object.keys(node.properties ?? {})) { names.add(name) }
    Object.values(node).forEach((value) => ruleNames(value, names))
  }

  return names
}

const changing = [...ruleNames(task.allOf)]
  .filter((name) => (name !== 'inputs' && name in task.properties))

// ['resolution', 'width', 'height']
```

### A schema per mode

Adding one constraint to the task schema **narrows it to a single mode**: the inputs of the mode become required and every other input is ruled out. The result is a regular JSON Schema, so a product with one item per mode can store one of these next to each item.

```javascript
const modeSchema = (mode) => {
  const pinned = {}

  const count = (mode.frames)
    ? { minimum: mode.frames.length, maximum: mode.frames.length }
    : mode.frameCount

  if (count) {
    pinned.frameImages = { minItems: count.minimum, maxItems: count.maximum }
  }

  for (const [path, value] of Object.entries(mode.values ?? {})) {
    const [input, field] = path.split('.')
    pinned[input] = { items: { required: [field], properties: { [field]: { const: value } } } }
  }

  return {
    allOf: [task, {
      required: (mode.inputs.length) ? ['inputs'] : [],
      properties: {
        inputs: { required: mode.inputs, maxProperties: mode.inputs.length, properties: pinned },
      },
    }],
  }
}

const firstFrameMode = modes.find((mode) => (mode.id === 'first-frame'))
const validateMode = compile(modeSchema(firstFrameMode))

const request = { ...base, inputs: firstFrame }

validateMode({ ...request, resolution: '768p' })           // true
validateMode({ ...request, width: 1344, height: 768 })     // false
validateMode({ ...base, width: 1344, height: 768 })        // false
```

The first two calls **settle the size parameters** of `first-frame`: it takes `resolution` and rejects `width` and `height`. The third is a valid `text` request, and the mode schema rejects it because the frame is missing. **Run the same test for each changing parameter** against each mode and you have the form of every mode, with no rule read by hand.

### A working request per mode

The mode schema also picks **the published example that fits the mode**, which gives each item a request that already ran.

```javascript
const { examples } = await (await fetch(document.info['x-examples'])).json()

const starting = examples.find((example) => (
  validateMode({ ...example.request, taskUUID: crypto.randomUUID() })
))

// starting.request: { taskType, model, positivePrompt, resolution, duration, inputs }
```

A mode with no published example starts from the closest one, with its inputs swapped for the inputs of the mode.

## Integrating a new model

1. **Find the model.** Read `/docs/models/index.json`, match on `id` or `air`, and fetch the document at `schema`.
2. **Check its status.** Skip a model that is not `live`. For a `deprecated` one, `x-deactivates-at` is the date it stops working and `x-replaced-by` is the model to move to.
3. **Build the interface from the task schema.** Give each input an upload slot and each core and settings parameter a control.
4. **Write the request.** The examples in `info["x-examples"]` are there if you want one that already ran to start from.
5. **Validate every request** against the task schema, as it is filled in and before sending it.
6. **Send it.** Long-running tasks use `"deliveryMethod": "async"` with [task polling](https://runware.ai/docs/models-api/task-polling.md) or [webhooks](https://runware.ai/docs/models-api/webhooks.md).
7. **Read the result** with the shape in `ResponseBody`. Set `includeCost` to get the charge back with it.

A product with separate modes adds two steps after the second: pick its items from `info["x-modes"]`, then build a schema per mode and validate against that one.

Every step reads from the schema, so the same code path **covers the next model** the day its schema is published.

---

## Errors

- **URL:** https://runware.ai/docs/models-api/errors
- **Description:** How the Runware API reports a failed request, what each error code means, and how to handle errors and retries in your integration.

## Introduction

When a request fails, the Runware API returns a JSON response containing an `errors` array. This format is consistent across both **HTTP REST** and **WebSocket** connections.

**Error Response**:

```json
{
  "errors": [
    {
      "code": "invalidApiKey",
      "message": "Invalid API key. Get one at https://my.runware.ai/signup",
      "parameter": "apiKey",
      "taskType": "authentication"
    }
  ]
}
```

Each object in the `errors` array represents a single failed operation. When you send multiple tasks in one request, **errors are scoped to the task that failed** and the rest may still succeed.

### Error fields

| Field | Type | Description |
| --- | --- | --- |
| `code` | string | A short identifier for the error (e.g., `invalidValue`, `failedGeneration`). |
| `message` | string | A human-readable explanation with details about what went wrong. |
| `parameter` | string | The request parameter related to the error, if applicable. |
| `taskType` | string | The task type of the request that failed. |
| `taskUUID` | string | The unique identifier of the request that failed, useful for debugging and support. |
| `retryable` | boolean | Whether sending the same task again can succeed. Set on every [task failure](https://runware.ai/docs/models-api/errors#task-failures), on models that use the [error codes](https://runware.ai/docs/models-api/errors#error-codes) below. |
| `retryAfter` | integer | The number of seconds to wait before retrying, on errors that name a wait. |
| `documentation` | string | A link to relevant documentation for the parameter. |

Log the full `message` and the `taskUUID` of every error. The message says **what went wrong in that particular request**, and the `taskUUID` is **what support needs to find it**.

### Rule fields

An error from the [error codes](https://runware.ai/docs/models-api/errors#error-codes) below also includes **the rule the request broke**, in fields beside the code. Read the limit from these fields instead of parsing the message. Each error includes only the fields that apply to it.

| Field | Type | Description |
| --- | --- | --- |
| `expectedType` | array | The JSON types the parameter accepts, such as `["integer", "string"]`. |
| `min`, `max` | number | The lowest and highest value the parameter takes. On a media file, the bounds of its `property`. |
| `exclusiveMin` | number | The value the parameter has to be greater than. |
| `multipleOf` | number | The step the value has to follow, such as a width in multiples of `64`. |
| `minLength`, `maxLength` | integer | The fewest and most characters a string takes. |
| `maxLengthNonAscii` | integer | The most characters a prompt takes when all of them are outside ASCII. A prompt that mixes both shares the budget with `maxLength`. |
| `pattern` | string | The regular expression the text has to match. |
| `minItems`, `maxItems` | integer | The fewest and most items a list takes, or several lists together when `parameters` names them. |
| `allowedValues` | array | The values the parameter takes. Next to `min` and `max`, the values it takes outside that range, such as `"auto"`. |
| `parameters` | array | The parameters the error is about: those that cannot be sent together, those of which you have to send one, a pair such as `width` and `height` whose combination the model doesn't offer, or lists whose items count toward one cap. |
| `groups` | array | Sets of parameters, one of which has to be sent in full. |
| `condition` | object | What in your request the rule depends on. It describes the request and never the rule, whose limit is in the fields above and in the `message`. It always names a `parameter`, and adds the `value` you sent in it, the `count` of items you sent in it, or `provided: false` when you left it out. When the rule depends on several parameters, such as a `width` and `height` pair, `parameters` lists them and `values` gives what you sent in each, in the same order. These six keys are the only ones `condition` takes. |
| `position` | string | The frame the request has to include, such as `first`. |
| `property` | string | The property of a media file that broke the rule, such as `duration`, `fileSize` or `fps`. |
| `actual`, `fps` | number | On a video with too many frames, the frames it would be processed as and the frame rate they were counted at, next to the `max` the model takes. |

## HTTP status codes

Over REST, the response also comes with **a standard HTTP status code**, which gives the general category of the failure.

| Code | Description |
| --- | --- |
| `400` | **Bad Request**. The request is invalid, such as a missing parameter or a value out of range. |
| `401` | **Unauthorized**. The API key is missing or invalid. |
| `402` | **Payment Required**. Your account balance is too low. |
| `403` | **Forbidden**. The API key has no permission for this request. |
| `404` | **Not Found**. The resource you asked for doesn't exist. |
| `429` | **Too Many Requests**. The model's queue is over capacity or your organization passed its rate limit, so the request was not processed. Retry after the wait in the `Retry-After` header. See [Rate Limits](https://runware.ai/docs/models-api/rate-limits.md). |
| `500` | **Server Error**. Something failed on Runware's side. |
| `502` | **Bad Gateway**. The provider that runs the model failed or was unavailable. |
| `503` | **Service Unavailable**. The service is down for a while, for maintenance or lack of capacity. |
| `504` | **Gateway Timeout**. The task did not finish within its time limit. |

**WebSocket connections have no HTTP status codes.** Read the `code` field in the error object instead to tell the categories apart.

## Error codes

Newer models answer with **a fixed set of codes**. The code names the kind of problem and the [rule fields](https://runware.ai/docs/models-api/errors#rule-fields) give the limit, so **one handler covers every model that uses them**. The Errors tab of each model's page says whether it does. Other models still answer with legacy codes, described under [Legacy error codes](https://runware.ai/docs/models-api/errors#legacy-error-codes).

### Request errors

The API refuses your request **before the task runs**, with HTTP `400`. **Change the request** before sending it again, since the same request fails the same way.

- `missingParameter`: You left out a parameter the model requires, or one that another parameter requires. `condition` says what makes it required, and `parameters`, `groups` or `position` say what you can send instead.
- `unsupportedParameter`: The model doesn't take the parameter you sent.
- `invalidType`: The value you sent has the wrong JSON type. `expectedType` lists the types the parameter accepts.
- `invalidValue`: The value you sent has the right type but falls outside the model's range, its set of values, its length or its number of items. The [rule fields](https://runware.ai/docs/models-api/errors#rule-fields), such as `min` and `max`, give the limit, and `condition` names what narrows it, such as a transparent background, which takes only some output formats.
- `conflictParameters`: You sent parameters that the model doesn't accept together. `parameters` lists them, and when it's a value that rules one out, such as a size, `condition` gives that value.
- `unreachableMedia`: The API couldn't download one of your media inputs.
- `invalidMedia`: One of your media inputs breaks a limit of the model, such as its format, file size, dimensions, duration or frame rate. `property` names the property, and `min` and `max` give its bounds. A file that fails a check once the task has started arrives as a [task failure](https://runware.ai/docs/models-api/errors#task-failures) instead.

**Request errors**:

```json
{
  "errors": [
    {
      "code": "invalidValue",
      "message": "Parameter 'duration' must be an integer from 2 to 45, or 'auto'.",
      "parameter": "duration",
      "expectedType": ["integer"],
      "min": 2,
      "max": 45,
      "allowedValues": ["auto"],
      "taskUUID": "a770f077-f413-47de-9dac-be0b26a35da6",
      "taskType": "videoInference"
    },
    {
      "code": "invalidMedia",
      "message": "The file in 'inputs.video' must be from 2 to 45 seconds long.",
      "parameter": "inputs.video",
      "property": "duration",
      "min": 2,
      "max": 45,
      "taskUUID": "b5b8a2c4-1f0e-4d3a-9c6b-7e8f9a0b1c2d",
      "taskType": "videoInference"
    }
  ]
}
```

### Task failures

A task failure means **the task could not be completed**. Most end a task the API already accepted, and reach you wherever the task's result would, in the response itself, through [task polling](https://runware.ai/docs/models-api/task-polling.md) or at your webhook. A request that [`safety.blockContent`](https://runware.ai/docs/models-api/content-safety.md) refuses fails before the task starts, so its error comes back in the response to the request, even with `deliveryMethod: "async"`. Every one includes `retryable`, so your code can decide **whether to send the task again** without matching codes.

Some checks on a file can only run once the task has started, such as whether a mask marks any area to edit. A file that fails one comes back the same way, as `invalidMedia` with the file's `parameter` and `property` and `retryable: false`, since the same file fails again.

- `rejectedContent`: Moderation refused the prompt, an input or the output, either the provider's own or the one that `safety.blockContent` turns on (HTTP `400`). The same content is refused again, so `retryable` is `false`.
- `rejectedRequest`: The provider refused the request for a reason the API could not check before sending it (HTTP `400`). The same request is refused again, so `retryable` is `false`.
- `unavailableProvider` (retryable): The provider was down, over capacity or rate limited, or the moderation that `safety.blockContent` turns on could not reach a verdict (HTTP `502`).
- `failedGeneration` (retryable): The generation failed for another reason (HTTP `502`).
- `timedOutTask` (retryable): The task did not finish within its time limit (HTTP `504`).

**Task failure**:

```json
{
  "errors": [
    {
      "code": "failedGeneration",
      "message": "The task could not be completed.",
      "retryable": true,
      "taskUUID": "3f6e2a9c-8b1d-4c7e-a5f0-2d9b6c4e1a73",
      "taskType": "videoInference"
    }
  ]
}
```

### Legacy error codes

Models outside the set above still answer with **legacy error codes**, such as `invalidDuration`. **Don't build on them.** Read the `message`, which says what went wrong, and the HTTP status, which gives the category.

## Handling errors

### Retries

When an error has `retryable`, **follow it**. A `true` means the same task can succeed if you send it again, and a `false` means it fails the same way until you change it.

Without `retryable`, **retry transient errors with exponential backoff**. They come back with HTTP `429` or a `5xx` status on REST, and with a code about capacity or the provider on WebSocket.

When an error has `retryAfter`, **wait that many seconds** before sending the task again and skip your own backoff delay for that attempt. This is the case for `serviceOverloaded`, which the API returns when a model's queue is over capacity. Over HTTP the wait also arrives in the `Retry-After` header.

A client error, such as an invalid parameter or a bad API key, **fails the same way until you fix the request**, so change it before sending it again. [Rate Limits](https://runware.ai/docs/models-api/rate-limits.md) shows how to build the retries.

### The SDKs

The [TypeScript](https://runware.ai/docs/tools/typescript/errors.md) and [Python](https://runware.ai/docs/tools/python/errors.md) SDKs sort every code, from this catalog and from earlier models, into **a small set of categories** such as `validation`, `safety`, `provider` and `timeout`. The error they raise includes the category and `retryable`, so the same handler works for every model. On models that use these codes, it also keeps the code and the [rule fields](https://runware.ai/docs/models-api/errors#rule-fields), in `apiCode` and `details` (`api_code` and `details` in Python).

---

## Rate Limits

- **URL:** https://runware.ai/docs/models-api/rate-limits
- **Description:** Understanding platform rate limits and best practices for building resilient integrations with Runware.

## Introduction

Runware runs on **shared infrastructure with finite processing capacity**. Queue-based systems balance load across users while prioritizing active workloads, and the REST API adds a **per-organization rate limit** that sits far above typical traffic.

Under load, **latency rises first**. Once a model's queue is over capacity, new requests for that model are **rejected right away with a retry hint**.

**Current approach:**

- **High rate limit** - A per-organization limit on the REST API is much higher than typical traffic.
- **Shared queues** - Requests are processed through model-specific queues with finite capacity.
- **Fair allocation** - Processing capacity is distributed fairly across active users.
- **Graceful degradation** - Under load, latency increases first. Once a queue is over capacity, new requests are rejected.

## What to expect

Under normal conditions, requests are processed quickly. **When platform capacity is reached**, here is what happens:

**1\. Queueing** - Requests enter a queue and wait for available processing capacity.

**2\. Increased latency** - Generation time increases as queue depth grows. This is normal and expected.

**3\. Overload rejection** - When a model's queue is over capacity, new requests for that model are rejected immediately with a retry hint. See [Overload rejections](https://runware.ai/docs/models-api/rate-limits#overload-rejections).

**4\. Long waits on sync requests** - A sync request over HTTP that is still running after 120 seconds returns its tasks as `processing`, and [task polling](https://runware.ai/docs/models-api/task-polling.md#long-running-sync-requests) retrieves the results.

**5\. Transient failures** - During peak demand, some requests may fail with retryable errors.

### HTTP status codes

You may encounter these status codes when capacity is constrained:

- **`429 Too Many Requests`** - The request was not accepted, because the model's queue is over capacity or your organization passed its rate limit. Retry after the wait in the `Retry-After` header.
- **`503 Service Unavailable`** - Temporary capacity constraint, retry recommended.
- **`504 Gateway Timeout`** - A task timed out, for example because a provider stopped responding.

All of these are transient and should be handled with retry logic.

### Overload rejections

When a model's queue is over capacity, the API rejects new requests for that model with the `serviceOverloaded` error code. The task is **rejected before it enters the queue**, so retrying it cannot run it twice.

**Error Response**:

```json
{
  "errors": [
    {
      "code": "serviceOverloaded",
      "message": "The service is temporarily unavailable due to high demand. Please retry your request in a few moments.",
      "taskType": "imageInference",
      "retryAfter": 7,
      "taskUUID": "f4cdf306-e3dc-4a58-ad64-0ad049518e2d"
    }
  ]
}
```

`retryAfter` is the **number of seconds to wait** before sending the task again. It follows the load on the queue, so the value changes from one rejection to the next. In a request with several tasks, read it on each rejected task.

Over HTTP, a response made up only of these rejections is a `429` with a `Retry-After` header. WebSocket messages have no headers, so read the field there.

### Organization rate limit

The REST API also applies a **rate limit per organization**, counted in results per second. Each requested result counts once, so a task with `numberResults` set to 4 counts as four. The limit sits far above typical traffic.

A request over the limit fails with the `inferenceRateLimitExceeded` error code and a `429`. The `Retry-After` header gives the wait in seconds, and the request **was not processed**, so sending it again cannot run it twice.

A single request that asks for more results than the limit allows at once fails with `inferenceRateLimitRequestTooLarge`. Retrying it unchanged fails again, so **split it into smaller requests**.

**REST responses report where your organization stands** against the limit in four headers, so a client can slow down before it is refused:

| Header | What it gives |
| --- | --- |
| `X-RateLimit-Limit` | Results per second your organization can sustain |
| `X-RateLimit-Burst` | Results it can send at once before the sustained rate applies |
| `X-RateLimit-Remaining` | Results it can send right now |
| `X-RateLimit-Reset` | Unix time, in seconds, when the full burst is available again |

## Third-party provider limits

We integrate with external AI providers like OpenAI, Black Forest Labs, ByteDance, and others. **Their rate limits and capacity constraints affect our service**, even when our infrastructure has available capacity.

> [!NOTE]
> Models from third-party providers are subject to the provider's own rate limits and capacity constraints. When a provider experiences high demand or enforces their limits, you may see reduced throughput or temporary unavailability for those specific models.

**What this means:**

- **Provider throttling appears as our errors** - You'll see 429, 503, or increased latency when upstream providers hit their limits.
- **We can't control their capacity** - Some providers enforce strict concurrency or rate limits that cascade to our service.
- **Model-specific constraints** - Check individual model documentation for provider-specific limitations.

This is an inherent part of working with third-party AI services, and why **a retry with backoff belongs in your client**.

## Best practices

### Implement retry logic

Retry capacity errors, and **wait for the time the API gives** whenever the response has one. Fall back to exponential backoff when it does not. A little random jitter on top keeps clients that were rejected together from all returning in the same second.

**TypeScript**:

```typescript
async function sendWithRetry(tasks: object[], maxRetries = 5) {
  for (let attempt = 0; ; attempt++) {
    const response = await fetch('https://api.runware.ai/v1', {
      method: 'POST',
      headers: {
        'Authorization': 'Bearer ' + RUNWARE_API_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(tasks),
    })

    const overCapacity = response.status === 429 || response.status === 503
    if (!overCapacity || attempt === maxRetries) {
      return response.json()
    }

    const hint = Number(response.headers.get('Retry-After'))
    const seconds = hint > 0 ? hint : 2 ** attempt
    await new Promise(resolve => setTimeout(resolve, (seconds + Math.random()) * 1000))
  }
}
```

**Python**:

```python
import random
import time
import httpx

def send_with_retry(tasks, max_retries=5):
    for attempt in range(max_retries + 1):
        response = httpx.post(
            'https://api.runware.ai/v1',
            headers={
                'Authorization': f'Bearer {RUNWARE_API_KEY}',
                'Content-Type': 'application/json',
            },
            json=tasks,
            timeout=None,
        )

        over_capacity = response.status_code in (429, 503)
        if not over_capacity or attempt == max_retries:
            return response.json()

        hint = response.headers.get('Retry-After', '')
        seconds = int(hint) if hint.isdigit() else 2 ** attempt
        time.sleep(seconds + random.random())
```

### Manage concurrency

**There is no fixed limit on concurrent requests.** Throughput is bounded by the organization rate limit and by each model's queue, both described above, and the rate limit headers and the `retryAfter` on a rejection tell your client how fast it can go.

**A burst aimed at one model fills that model's queue first**, and requests past its capacity are rejected until it drains. Spread a large batch over time, or cap how many requests your client keeps open at once. For sustained high volume, [talk to our team](https://runware.ai/contact-sales) about capacity.

### Monitor response times

Track generation latency as a proxy for platform capacity:

- **Consistent sub-30s responses** - Healthy capacity, system operating normally.
- **Increasing latency trends** - Approaching capacity limits, consider reducing concurrency.
- **Frequent rejections or timeouts** - Queue saturation, implement backoff or reduce request volume.

## Model-specific capacity

Some models have limited infrastructure due to hardware requirements, demand patterns, or provider constraints:

**High-demand models** - Popular models may experience longer queues during peak hours.

**Resource-intensive models** - Video generation and large models require significant GPU resources, limiting concurrent capacity. Check individual model documentation for specific constraints.

**Third-party provider models** - Models from external providers are subject to their capacity constraints and rate limits.

> [!NOTE]
> For production deployments requiring guaranteed capacity or SLAs on specific models, contact our sales team to discuss dedicated infrastructure options.

## What's coming

We're actively developing improvements to provide more predictable performance:

**Tiered concurrency limits** - Predictable limits based on usage tier, with clear thresholds and automatic scaling.

**Capacity reservations** - Guaranteed throughput for enterprise users with dedicated infrastructure.

**Real-time capacity metrics** - API endpoints showing current queue depth and estimated processing times.

**Serverless scaling** - Dynamic model loading for improved availability and reduced cold starts.

## Summary

**Current state:**

- Shared infrastructure with finite capacity, and a high per-organization rate limit on the REST API
- Queueing under load, then rejection with a retry hint once a queue is over capacity
- Third-party provider limits affect service availability

**Your responsibilities:**

- Retry capacity errors, waiting for `Retry-After` when the response has it
- Manage concurrency (2-4 concurrent requests recommended)
- Monitor latency and adjust request patterns

**Need guarantees?**

- Contact sales for dedicated capacity, SLAs, and custom infrastructure

Follow these and your integration **absorbs a capacity constraint instead of failing on it**.

---

## Pricing

- **URL:** https://runware.ai/docs/models-api/pricing
- **Description:** How Runware charges for a generation, where the price of each model lives, and how to read pricing data as JSON.

## Introduction

You pay for what each request uses, in USD, with **no subscription and no minimum spend**. Your balance is deducted as you generate and it never expires.

Two things decide what a generation costs: **the model you call** and **what you ask it for**. A 10 second video costs more than a 5 second one, and a 2048 × 2048 image costs more than a 512 × 512 one.

## How a model is priced

**Most models charge a rate per unit.** The unit is whatever the model produces or consumes, from a second of video to a million tokens. Multiply the units you asked for by the rate and you know the price before you send the request.

**Some models are billed by compute time.** The charge follows the GPU time your request uses, so every setting that gives it more work to do makes it cost more. These models publish measured runs instead of a rate: real generations, each with the settings that produced it and what it was charged.

Compute time also works in your favor. **When an optimization cuts the GPU time a model needs, the cost of a generation drops with it**, with no change on your side and no new price to adopt.

## What changes the cost

**Anything that gives the model more work to do costs more.** These are the usual ones, and they are examples rather than the whole list.

| Factor | Effect |
| --- | --- |
| **Model** | Sets the rate, or the hardware and optimizations the run uses. |
| **Resolution** | More pixels take longer to generate, and some models price each tier separately. |
| **Duration** | Video and audio are usually charged per second of output. |
| **Steps** | Each step is another pass through the model. |
| **Number of outputs** | `numberResults` multiplies the cost of the task. |

A model can charge for other things too, such as each reference image past the first few, or the characters of a script it has to read. **The rate card on the model's page lists every unit that model bills by.**

## Where the price of a model lives

A model with a published price has a **Cost and speed** panel on its page, with the rates, the measured runs, and example generations with their price and the time they took. When a model is running a temporary offer, a badge shows it there, and **what you are charged while the offer lasts is lower than the listed rate**.

Start at the [Models](https://runware.ai/docs/models) section. **A model with a rate tells you what a request costs before you send it.** One billed by compute time tells you after it runs, and its measured runs are there to size it up first.

## Pricing data as JSON

The same data is published as JSON, so an agent or a script can read prices without scraping a page.

| Endpoint | What it holds |
| --- | --- |
| `/docs/models/index.json` | Every public model with its id, AIR, capabilities, and the URL of its schema. |
| `/docs/models/<model>/schema.json` | The OpenAPI document for one model. Pricing is in `info["x-pricing"]`. |
| `/docs/models/<model>/examples.json` | The runs behind the example prices, each with its request and response. |

Ask any model for its pricing block and you get **the shape that fits how it charges**. The example lists are shortened here.

**Per second**:

```bash
curl -s https://runware.ai/docs/models/alibaba-wan3-0/schema.json | jq '.info["x-pricing"]'
```

```json
{
  "currency": "USD",
  "docs": "https://runware.ai/docs/models-api/pricing",
  "rates": [
    { "amount": 0.05, "unit": "durationSecond", "label": "480p", "display": "$0.05 per second" },
    { "amount": 0.1, "unit": "durationSecond", "label": "720p", "display": "$0.10 per second" },
    { "amount": 0.2, "unit": "durationSecond", "label": "1080p", "display": "$0.20 per second" }
  ],
  "examples": [
    {
      "id": "mycelium-packaging-factory-b-roll",
      "configuration": "first-frame · 720p · 5s",
      "price": 0.504,
      "latencyMs": 127753
    }
  ]
}
```

**Per run**:

```bash
curl -s https://runware.ai/docs/models/prunaai-p-image-ideogram/schema.json | jq '.info["x-pricing"]'
```

```json
{
  "currency": "USD",
  "docs": "https://runware.ai/docs/models-api/pricing",
  "rates": [
    { "amount": 0.003, "unit": "output", "label": "1K - very low thinking", "display": "$0.003 per image" },
    { "amount": 0.006, "unit": "output", "label": "2K - very low thinking", "display": "$0.006 per image" }
  ],
  "examples": [
    {
      "id": "stage-backdrop-conservation-book-cover",
      "configuration": "text-to-image",
      "price": 0.0225,
      "latencyMs": 16427
    }
  ]
}
```

**Per token**:

```bash
curl -s https://runware.ai/docs/models/minimax-m3/schema.json | jq '.info["x-pricing"]'
```

```json
{
  "currency": "USD",
  "docs": "https://runware.ai/docs/models-api/pricing",
  "basis": "token",
  "rates": [
    { "amount": 3e-07, "unit": "inputToken", "label": "≤ 512K context", "display": "$0.30 per 1M input tokens" },
    { "amount": 6e-07, "unit": "inputToken", "label": "> 512K context", "display": "$0.60 per 1M input tokens" },
    { "amount": 1.2e-06, "unit": "outputToken", "label": "≤ 512K context", "display": "$1.20 per 1M output tokens" },
    { "amount": 2.4e-06, "unit": "outputToken", "label": "> 512K context", "display": "$2.40 per 1M output tokens" },
    { "amount": 6e-08, "unit": "cachedInputToken", "label": "≤ 512K context", "display": "$0.06 per 1M cached tokens" },
    { "amount": 1.2e-07, "unit": "cachedInputToken", "label": "> 512K context", "display": "$0.12 per 1M cached tokens" }
  ],
  "examples": [
    {
      "id": "forced-utc-time-function-call",
      "configuration": "tool-calling",
      "price": 0.000136,
      "latencyMs": 1230
    }
  ]
}
```

**Compute time**:

```bash
curl -s https://runware.ai/docs/models/alibaba-z-image/schema.json | jq '.info["x-pricing"]'
```

```json
{
  "currency": "USD",
  "docs": "https://runware.ai/docs/models-api/pricing",
  "measured": [
    { "configuration": "512×512 · steps 20", "price": 0.0013, "latencyMs": 6175 },
    { "configuration": "1024×1024 · steps 20", "price": 0.0045, "latencyMs": 16846 },
    { "configuration": "1024×1024 · steps 50", "price": 0.0102, "latencyMs": 20374 }
  ],
  "examples": [
    {
      "id": "chicken-embryo-cutaway-workbook-illustration",
      "configuration": "inpaint · 896×1152",
      "price": 0.0045,
      "latencyMs": 19568
    }
  ]
}
```

A model billed by compute time has no `rates`. It has `measured` instead, with the price of each configuration we ran. **Most of both kinds carry `examples`** as well, the runs behind those numbers.

### Reading a rate

`amount` and `unit` are the price a program should calculate with. `display` is the same value written out for a person to read.

**Token rates are stored per token and displayed per million.** An `amount` of `0.00001` on `inputToken` is `$10.00 per 1M input tokens`, which is what `display` says.

`label` says which configuration the rate applies to, such as `720p` or `≤ 272K context`. **`after` means the rate only starts applying beyond that many units**, like the sixth reference image onwards.

| Unit | One unit is |
| --- | --- |
| `output` | One generation, whatever it produced. |
| `durationSecond` | One second of the video or audio returned. |
| `computeSecond` | One second of GPU time. |
| `gigabyteSecond` | One gigabyte of memory held for one second. |
| `step` | One inference step. |
| `inputImage` | One image handed to the model. |
| `inputMegapixel`, `outputMegapixel` | One megapixel in, or one megapixel out. |
| `character`, `utf8Byte` | One character, or one byte, of the input text. |
| `inputToken`, `outputToken` | One token read, or one token produced. |
| `cachedInputToken`, `cacheWriteToken` | One input token served from the cache, or written into it. |
| `use` | One use of a tool or extra the model runs during the request, as many times as it decides, such as a web or image search. `label` names what is used. It adds to the other rates and is never a price on its own. |

**A `basis` field appears when the rates are not exactly what a request costs.** `token` means the bill follows how much the model produced, `passthrough` means the provider prices each job and the rates are typical, `floor` means a request that produces more than the rates cover is billed per token, and `plusTokens` means the prompt and any text answered with are billed on top.

### Temporary offers

While a model runs a temporary offer, its pricing block carries a `sale` object, and each rate gains `saleAmount` and `saleDisplay`, which hold **the rate with the discount applied**. That is what a request costs until the offer ends.

```json
{
  "currency": "USD",
  "docs": "https://runware.ai/docs/models-api/pricing",
  "rates": [
    {
      "amount": 0.04,
      "unit": "durationSecond",
      "label": "768p",
      "display": "$0.04 per second",
      "saleAmount": 0.02,
      "saleDisplay": "$0.02 per second"
    }
  ],
  "sale": {
    "title": "50% OFF",
    "description": "50% off all generations until December 31, 2026",
    "percentOff": 50,
    "endsAt": "2026-12-31T23:00:00Z"
  }
}
```

`endsAt` is **the moment the offer stops**, in UTC. The document can still carry an offer after that moment, so **check it against the current time** before you show a sale price.

An offer that covers only some generations names them in `appliesTo`, such as `4K images`. There **every rate stays at its list price**, with no `saleAmount`, because the same rate bills generations inside and outside the offer.

### What the example prices are

Examples are **real generations we ran and paid for**, with at least one for every mode the model supports. They are picked to cover the features of the model, from plain text to image up to editing with references, and each one has the settings that produced it, its price and how long it took.

**They are not averages, and they are not a sample of what other customers do.** For a request that matches none of them, take the rate and multiply, or run it once and read the cost it returns.

> [!NOTE]
> `examples.json` includes the full request body of each example next to its price. Sending that body back to the API runs the same request, so you can check the cost of a workflow before wiring it into your product.

## The cost of a request you send

Add `includeCost` to any task and the response includes a `cost` field with the USD amount deducted for it.

**TypeScript**:

```typescript
import { createClient } from '@runware/sdk'

const client = await createClient({ apiKey: process.env.RUNWARE_API_KEY })

const [result] = await client.run({
  model: 'bfl:flux@3-image-klein',
  positivePrompt: 'a red apple on a wooden table',
  width: 1024,
  height: 1024,
  includeCost: true
})
```

**Python**:

```python
import asyncio
import os

from runware import Runware

async def main():
    async with Runware(api_key=os.environ["RUNWARE_API_KEY"]) as client:
        results = await client.run({
            "model": "bfl:flux@3-image-klein",
            "positivePrompt": "a red apple on a wooden table",
            "width": 1024,
            "height": 1024,
            "includeCost": True
        })

asyncio.run(main())
```

**cURL**:

```bash
curl https://api.runware.ai/v1 \
  -H "Authorization: Bearer $RUNWARE_API_KEY" \
  -H "Content-Type: application/json" \
  -d '[
    {
      "taskType": "imageInference",
      "taskUUID": "39d7207a-343e-4198-9c40-ef6d302cadb3",
      "model": "bfl:flux@3-image-klein",
      "positivePrompt": "a red apple on a wooden table",
      "width": 1024,
      "height": 1024,
      "includeCost": true
    }
  ]'
```

**CLI**:

```bash
runware run bfl:flux@3-image-klein \
  positivePrompt="a red apple on a wooden table" \
  width=1024 \
  height=1024 \
  includeCost=true
```

**JSON**:

```json
{
  "taskType": "imageInference",
  "taskUUID": "39d7207a-343e-4198-9c40-ef6d302cadb3",
  "model": "bfl:flux@3-image-klein",
  "positivePrompt": "a red apple on a wooden table",
  "width": 1024,
  "height": 1024,
  "includeCost": true
}
```

**Failed generations are not charged.** You only pay for tasks that returned a result.

## Balance and payments

All amounts are in USD. **Requests are paid from a prepaid balance** that you add funds to in the [Dashboard](https://runware.ai/dashboard), where you can also turn on **auto top-up** so it refills when it falls below a threshold. [Balances](https://runware.ai/docs/models-api/accounts.md#balances) covers auto top-up, its monthly limit and the low balance alert.

For high volume work, [talk to sales](https://runware.ai/contact) about custom pricing.

---

## Task Polling

- **URL:** https://runware.ai/docs/models-api/task-polling
- **Description:** Retrieve results from async operations using the getResponse task. Learn how to poll for status updates and fetch completed results.

## Introduction

Some operations like video generation require extended processing time. Instead of holding the connection open, you can set `"deliveryMethod": "async"` on your request to **queue the task for asynchronous processing**. You receive an acknowledgment immediately, then use the `getResponse` task to poll for status updates and retrieve the final result when ready.

[Webhooks](https://runware.ai/docs/models-api/webhooks.md) are the alternative: results arrive by HTTP POST as soon as they are ready, **with no polling at all**.

> [!NOTE]
> If you are using the [TypeScript](https://runware.ai/docs/tools/typescript.md) or [Python](https://runware.ai/docs/tools/python.md) SDK, async polling is handled automatically. You do not need to call `getResponse` directly. This page is relevant if you are integrating with the raw API.

### How it works

When you call `getResponse` with a task UUID from an async operation, the system:

1. **Checks active operations** and finds the running async task and all its generations.
2. **Returns the current status** of each generation: `processing`, `success`, or `error`.
3. **Provides results as they become available.** Completed generations include their final outputs, so you can access partial results without waiting for everything to finish.

> [!NOTE]
> Polling best practices
> 
> Implement **exponential backoff** when polling to avoid overwhelming the API. Start with 1-2 second intervals and gradually increase the delay between requests.
> 
> For tasks with predictable durations (like video generation), consider adding an **initial delay** before your first poll to reduce unnecessary requests.

### Long-running sync requests

A sync request over HTTP **waits up to 120 seconds** for its results. A task still running at that point **continues as an async task**. The response returns what has finished plus one row per unfinished task, with `status` set to `processing` and the `taskUUID` you sent:

```json
{
  "data": [
    {
      "taskType": "videoInference",
      "taskUUID": "f9ad1f4c-a567-4d6a-b98d-db74eb9ce584",
      "status": "processing"
    }
  ]
}
```

Poll the task with `getResponse` exactly as you would any async task, and you get its result when it finishes or its error if it fails. **Sending the task again** starts a second generation that you also pay for. For a task with several results, `getResponse` returns **the complete set**, including any results that already came back in the sync response.

The [TypeScript](https://runware.ai/docs/tools/typescript.md) and [Python](https://runware.ai/docs/tools/python.md) SDKs **do this polling for you** from version 1.8.1, so a sync call over REST still returns its results.

### Recovering a long task

A video task can run for minutes, and **every task that runs is billed**, whether or not your code receives its result. When something breaks mid-task, **find the task you already paid for** before you send a new one, since a new `taskUUID` is always a new generation.

- **An async submission with no reply:** send the same task again with the same `taskUUID`. If the first one arrived, the repeat of an image or video task is refused with `conflictTaskUUID` and the first one keeps running, so poll it with `getResponse`. If it never arrived, this one runs.
- **A sync request whose connection dropped:** the API keeps no record of a sync `taskUUID`, so the same task sent again **runs and is billed a second time**. Read it back with [`getTaskDetails`](https://runware.ai/docs/models-api/task-details.md) instead, which shows the request with an empty `response` while the task runs and the result once it ends. In the first seconds it can answer `taskNotFound` for a task that did arrive, so read again before you conclude it is lost. For work that takes minutes, send it async from the start.
- **A rejection for load:** `serviceOverloaded` means the task never entered the queue. Send it again after the `retryAfter` seconds the error gives ([Rate Limits](https://runware.ai/docs/models-api/rate-limits.md)).
- **A sync request past 120 seconds:** it continues as async, so poll it as [Long-running sync requests](https://runware.ai/docs/models-api/task-polling#long-running-sync-requests) describes.
- **A webhook that arrives twice:** recognize the repeat by its task and result UUIDs, as [Handling duplicates](https://runware.ai/docs/models-api/webhooks.md#handling-duplicates) shows.
- **An expired result:** output URLs last 7 days, or 60 seconds under [Zero Data Retention](https://runware.ai/docs/models-api/zero-data-retention.md), and stop working after that. Download the file when the result arrives, or set `ttl` on the request to change how long it lasts.

## Request

The Runware API always accepts an array of objects as input, where each object represents a **specific task to be performed**. The structure varies depending on the workflow and features used.

The following example shows the structure of a request object.

**TypeScript**:

```typescript
import { createClient } from '@runware/sdk'

const client = await createClient({ apiKey: process.env.RUNWARE_API_KEY })

const [result] = await client.run({
  taskType: 'getResponse',
  taskUUID: '50836053-a0ee-4cf5-b9d6-ae7c5d140ada'
})
```

**Python**:

```python
import asyncio
import os

from runware import Runware

async def main():
    async with Runware(api_key=os.environ["RUNWARE_API_KEY"]) as client:
        results = await client.run({
            "taskType": "getResponse",
            "taskUUID": "50836053-a0ee-4cf5-b9d6-ae7c5d140ada"
        })

asyncio.run(main())
```

**cURL**:

```bash
curl https://api.runware.ai/v1 \
  -H "Authorization: Bearer $RUNWARE_API_KEY" \
  -H "Content-Type: application/json" \
  -d '[
    {
      "taskType": "getResponse",
      "taskUUID": "50836053-a0ee-4cf5-b9d6-ae7c5d140ada"
    }
  ]'
```

**CLI**:

```bash
runware result 50836053-a0ee-4cf5-b9d6-ae7c5d140ada
```

**JSON**:

```json
{
  "taskType": "getResponse",
  "taskUUID": "50836053-a0ee-4cf5-b9d6-ae7c5d140ada"
}
```

---

### [taskType](https://runware.ai/docs/models-api/task-polling#request-tasktype)

- **Type**: `string`
- **Required**: true
- **Value**: `getResponse`

Identifier for the type of task being performed.

### [taskUUID](https://runware.ai/docs/models-api/task-polling#request-taskuuid)

- **Type**: `string`
- **Required**: true
- **Format**: `UUID v4`

UUID v4 identifier for tracking tasks and matching async responses. Must be unique per task.

## Response

**All requests return the same response format.** Processing and successful generations appear in the `data` array, and failed ones move to the `errors` array.

```json
{
  "data": [
    {
      "taskType": "videoInference",
      "taskUUID": "24cd5dff-cb81-4db5-8506-b72a9425f9d1",
      "status": "processing",
      "progress": 47
    },
    {
      "taskType": "videoInference",
      "taskUUID": "24cd5dff-cb81-4db5-8506-b72a9425f9d1",
      "status": "success",
      "videoUUID": "b7db282d-2943-4f12-992f-77df3ad3ec71",
      "videoURL": "https://vm.runware.ai/video/os/a14d18/ws/2/vi/b7db282d-2943-4f12-992f-77df3ad3ec71.mp4",
      "cost": 0.18
    }
  ],
  "errors": [
    {
      "code": "timeoutProvider",
      "status": "error",
      "message": "The external provider did not respond within the timeout window. The request was automatically terminated.",
      "documentation": "https://runware.ai/docs/models-api/errors",
      "taskUUID": "24cd5dff-cb81-4db5-8506-b72a9425f9d1"
    }
  ]
}
```

---

### [taskType](https://runware.ai/docs/models-api/task-polling#response-tasktype)

- **Type**: `string`
- **Required**: true

Identifier for the type of task this response belongs to.

**Possible values**: `authentication` `imageInference` `videoInference` `audioInference` `textInference` `3dInference` `modelSearch` `modelUpload` `accountManagement` `imageUpload` `mediaStorage` `getResponse` `caption` `controlNetPreprocess` `imageMasking` `promptEnhance` `removeBackground` `upscale` `vectorize` `training` `tools` `ping`

### [taskUUID](https://runware.ai/docs/models-api/task-polling#response-taskuuid)

- **Type**: `string`
- **Required**: true
- **Format**: `UUID v4`

UUID v4 identifier echoed from the original request, used to match async responses to their tasks.

### [status](https://runware.ai/docs/models-api/task-polling#response-status)

- **Type**: `string`
- **Required**: true

Current status of the task.

**Possible values**: `processing` `success` `error`

### [progress](https://runware.ai/docs/models-api/task-polling#response-progress)

- **Type**: `integer`
- **Min**: `0`
- **Max**: `100`

Task progress as a percentage from 0 to 100. Returned while `status` is `processing`, and only for tasks that support progress reporting.

### [error](https://runware.ai/docs/models-api/task-polling#response-error)

- **Path**: `error.code`
- **Type**: `object (2 properties)`

Error details if the task failed.

#### [code](https://runware.ai/docs/models-api/task-polling#response-error-code)

- **Path**: `error.code`
- **Type**: `string`

Error code.

#### [message](https://runware.ai/docs/models-api/task-polling#response-error-message)

- **Path**: `error.message`
- **Type**: `string`

Error message description.

---

## Streaming (SSE)

- **URL:** https://runware.ai/docs/models-api/streaming
- **Description:** Stream text inference results token-by-token using Server-Sent Events. Learn how to enable streaming and parse the SSE response format.

## Introduction

Streaming lets you receive text inference responses **token-by-token as they are generated**, rather than waiting for the entire response to complete. Results are delivered via [Server-Sent Events](https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events) (SSE), a lightweight HTTP-based protocol designed for real-time, server-to-client data delivery.

Reach for it in chat interfaces and anywhere **perceived latency matters**. Instead of a multi-second wait followed by a wall of text, your users see the response appear progressively.

Streaming is available for all text inference models and works alongside the existing `sync` and `async` delivery methods.

## Enabling streaming

Add `"deliveryMethod": "stream"` to your request. Everything else stays the same:

**TypeScript**:

```typescript
import { createClient } from '@runware/sdk'

const client = await createClient({ apiKey: process.env.RUNWARE_API_KEY })

const [result] = await client.run({
  model: 'minimax:m3@0',
  deliveryMethod: 'stream',
  messages: [
    {
      role: 'user',
      content: 'Hello'
    }
  ],
  settings: {
    maxTokens: 4096,
    temperature: 1
  }
})
```

**Python**:

```python
import asyncio
import os

from runware import Runware

async def main():
    async with Runware(api_key=os.environ["RUNWARE_API_KEY"]) as client:
        results = await client.run({
            "model": "minimax:m3@0",
            "deliveryMethod": "stream",
            "messages": [
                {
                    "role": "user",
                    "content": "Hello"
                }
            ],
            "settings": {
                "maxTokens": 4096,
                "temperature": 1
            }
        })

asyncio.run(main())
```

**cURL**:

```bash
curl https://api.runware.ai/v1 \
  -H "Authorization: Bearer $RUNWARE_API_KEY" \
  -H "Content-Type: application/json" \
  -d '[
    {
      "taskType": "textInference",
      "taskUUID": "a770f077-f413-47de-9dac-be0b26a35da6",
      "model": "minimax:m3@0",
      "deliveryMethod": "stream",
      "messages": [
        {
          "role": "user",
          "content": "Hello"
        }
      ],
      "settings": {
        "maxTokens": 4096,
        "temperature": 1
      }
    }
  ]'
```

**CLI**:

```bash
runware run minimax:m3@0 \
  deliveryMethod=stream \
  messages.0.role=user \
  messages.0.content=Hello \
  settings.maxTokens=4096 \
  settings.temperature=1
```

**JSON**:

```json
{
  "taskType": "textInference",
  "taskUUID": "a770f077-f413-47de-9dac-be0b26a35da6",
  "model": "minimax:m3@0",
  "deliveryMethod": "stream",
  "messages": [
    {
      "role": "user",
      "content": "Hello"
    }
  ],
  "settings": {
    "maxTokens": 4096,
    "temperature": 1
  }
}
```

The response is **an SSE stream instead of a single JSON object**. Each event includes a chunk of the generated text that you can display immediately.

## Delivery methods compared

The `deliveryMethod` parameter controls how results are returned. Streaming is one of three options available for text inference tasks:

| Value | Behavior | Best for |
| --- | --- | --- |
| `sync` | Waits for the full response, returns it as a single JSON object. This is the default. Over HTTP, a response still generating after 120 seconds returns as `processing` and is retrieved with [Task Polling](https://runware.ai/docs/models-api/task-polling.md#long-running-sync-requests). | Simple integrations, short responses |
| `stream` | Streams tokens as SSE events as they are generated. | Chat UIs, long-form generation |
| `async` | Returns immediately with a task acknowledgment. Poll for results using [Task Polling](https://runware.ai/docs/models-api/task-polling.md). | Background processing, long-running tasks |

## SSE response format

The response is a standard SSE stream. Each event is a line prefixed with `data:`, followed by a JSON object, and terminated by a blank line. **The stream ends with a `data: [DONE]` sentinel.** The server may send `: ping` comments as keepalives, which should be ignored.

```text
: ping

data: {"taskUUID":"a770f077-f413-47de-9dac-be0b26a35da6","taskType":"textInference","delta":{"text":"Hello"},"finishReason":null}

data: {"taskUUID":"a770f077-f413-47de-9dac-be0b26a35da6","taskType":"textInference","delta":{"text":" there"},"finishReason":null}

data: {"taskUUID":"a770f077-f413-47de-9dac-be0b26a35da6","taskType":"textInference","delta":{},"finishReason":"stop"}

data: [DONE]
```

### Parsing rules

Follow these steps to parse the SSE stream:

1. **Skip blank lines** and comment lines (lines starting with `:`).
2. **Strip the `data:` prefix** from each event line.
3. **Stop when you see `data: [DONE]`**, which signals the end of the stream.
4. **Parse each remaining line as JSON**.
5. **Read the text** from `delta.text`.
6. **Check for errors** by looking for an `errors` array in the parsed object.

### Content chunks

During generation, each event includes a piece of the response text in `delta.text`. **Concatenate these chunks to build the full response**:

```text
data: {"taskUUID":"a770f077-f413-47de-9dac-be0b26a35da6","taskType":"textInference","delta":{"text":"The"},"finishReason":null}

data: {"taskUUID":"a770f077-f413-47de-9dac-be0b26a35da6","taskType":"textInference","delta":{"text":" answer"},"finishReason":null}

data: {"taskUUID":"a770f077-f413-47de-9dac-be0b26a35da6","taskType":"textInference","delta":{"text":" is"},"finishReason":null}

data: {"taskUUID":"a770f077-f413-47de-9dac-be0b26a35da6","taskType":"textInference","delta":{"text":" 42."},"finishReason":null}
```

### Reasoning chunks

Some models perform internal reasoning before generating the final response. For these models, reasoning tokens arrive **first** in `delta.reasoningContent`, followed by the actual response in `delta.text`.

```text
// Reasoning chunks - delta.reasoningContent
data: {"taskUUID":"6e879837-4b2a-4c1d-ae5f-8f3c21b07a92","taskType":"textInference","delta":{"reasoningContent":"The user asks: \"What is 2+2? Be brief.\" They want a short answer. It's a simple arithmetic: 4. Provide"}}

data: {"taskUUID":"6e879837-4b2a-4c1d-ae5f-8f3c21b07a92","taskType":"textInference","delta":{"reasoningContent":" short answer."}}

// Actual response - switches to delta.text
data: {"taskUUID":"6e879837-4b2a-4c1d-ae5f-8f3c21b07a92","taskType":"textInference","delta":{"text":"4"},"finishReason":null}
```

**Reasoning content is separate from the answer**, so you can put it behind a collapsible section or a debug panel while the final response streams to the user.

### Multiple results

When you set `numberResults` greater than 1, multiple completions stream on the same connection. **Each chunk includes a `resultIndex`**, because all results share the same `taskUUID`:

```text
data: {"taskUUID":"a770f077-f413-47de-9dac-be0b26a35da6","taskType":"textInference","resultIndex":0,"delta":{"text":"Paris"},"finishReason":null}

data: {"taskUUID":"a770f077-f413-47de-9dac-be0b26a35da6","taskType":"textInference","resultIndex":1,"delta":{"text":"The capital"},"finishReason":null}

data: {"taskUUID":"a770f077-f413-47de-9dac-be0b26a35da6","taskType":"textInference","resultIndex":0,"delta":{},"finishReason":"stop"}

data: {"taskUUID":"a770f077-f413-47de-9dac-be0b26a35da6","taskType":"textInference","resultIndex":1,"delta":{"text":" is Paris."},"finishReason":null}

data: {"taskUUID":"a770f077-f413-47de-9dac-be0b26a35da6","taskType":"textInference","resultIndex":1,"delta":{},"finishReason":"stop"}

data: [DONE]
```

Group chunks by `resultIndex` to reconstruct each result independently. Results may finish at different times.

### Final chunk and finish reason

The last content-bearing event includes a `finishReason` value that tells you why the model stopped generating:

| Finish reason | Meaning |
| --- | --- |
| `stop` | The model completed its response naturally. |
| `length` | The response hit the `maxTokens` limit. |
| `content_filter` | Content was filtered by the safety system. |
| `tool_calls` | The model is requesting a tool call. |
| `tool_use` | The model is requesting a tool use. |
| `unknown` | The model stopped for an unrecognized reason. |

```text
data: {"taskUUID":"6e879837-4b2a-4c1d-ae5f-8f3c21b07a92","taskType":"textInference","delta":{},"finishReason":"stop"}

data: [DONE]
```

### Cost and usage

Cost and token usage are reported in the **final chunk** of the stream, but only when explicitly requested:

- Set **`includeCost: true`** to receive the `cost` field with the total price of the request in USD. Useful for tracking spend and billing.
- Set **`includeUsage: true`** to receive the `usage` object with detailed token counts and processing metadata. Useful for monitoring context window usage and optimizing prompts.

**TypeScript**:

```typescript
import { createClient } from '@runware/sdk'

const client = await createClient({ apiKey: process.env.RUNWARE_API_KEY })

const [result] = await client.run({
  model: 'minimax:m3@0',
  deliveryMethod: 'stream',
  messages: [
    {
      role: 'user',
      content: 'What is 2+2? Be brief.'
    }
  ],
  settings: {
    maxTokens: 4096,
    temperature: 1
  },
  includeCost: true,
  includeUsage: true
})
```

**Python**:

```python
import asyncio
import os

from runware import Runware

async def main():
    async with Runware(api_key=os.environ["RUNWARE_API_KEY"]) as client:
        results = await client.run({
            "model": "minimax:m3@0",
            "deliveryMethod": "stream",
            "messages": [
                {
                    "role": "user",
                    "content": "What is 2+2? Be brief."
                }
            ],
            "settings": {
                "maxTokens": 4096,
                "temperature": 1
            },
            "includeCost": True,
            "includeUsage": True
        })

asyncio.run(main())
```

**cURL**:

```bash
curl https://api.runware.ai/v1 \
  -H "Authorization: Bearer $RUNWARE_API_KEY" \
  -H "Content-Type: application/json" \
  -d '[
    {
      "taskType": "textInference",
      "taskUUID": "a770f077-f413-47de-9dac-be0b26a35da6",
      "model": "minimax:m3@0",
      "deliveryMethod": "stream",
      "messages": [
        {
          "role": "user",
          "content": "What is 2+2? Be brief."
        }
      ],
      "settings": {
        "maxTokens": 4096,
        "temperature": 1
      },
      "includeCost": true,
      "includeUsage": true
    }
  ]'
```

**CLI**:

```bash
runware run minimax:m3@0 \
  deliveryMethod=stream \
  messages.0.role=user \
  messages.0.content="What is 2+2? Be brief." \
  settings.maxTokens=4096 \
  settings.temperature=1 \
  includeCost=true \
  includeUsage=true
```

**JSON**:

```json
{
  "taskType": "textInference",
  "taskUUID": "a770f077-f413-47de-9dac-be0b26a35da6",
  "model": "minimax:m3@0",
  "deliveryMethod": "stream",
  "messages": [
    {
      "role": "user",
      "content": "What is 2+2? Be brief."
    }
  ],
  "settings": {
    "maxTokens": 4096,
    "temperature": 1
  },
  "includeCost": true,
  "includeUsage": true
}
```

The final chunk before `[DONE]` will include both fields:

```text
data: {"taskUUID":"6e879837-4b2a-4c1d-ae5f-8f3c21b07a92","taskType":"textInference","delta":{},"finishReason":"stop","usage":{"promptTokens":51,"completionTokens":38,"totalTokens":89},"cost":0.000061}

data: [DONE]
```

### Error handling

If an error occurs during streaming, the event will contain an `errors` array instead of a `delta` object.

```json
{
  "errors": [
    {
      "code": "timeoutProvider",
      "message": "The provider timed out while generating the response.",
      "taskType": "textInference",
      "taskUUID": "a770f077-f413-47de-9dac-be0b26a35da6"
    }
  ]
}
```

**Check for `errors` in your parsing logic**, not only for text chunks. The fields follow the same structure as [standard API errors](https://runware.ai/docs/models-api/errors.md).

## Code examples

**cURL**:

```bash
# The -N flag disables curl's output buffering so chunks print as they arrive.

curl -N -X POST https://api.runware.ai/v1 \
  -H "Authorization: Bearer $RUNWARE_API_KEY" \
  -H "Content-Type: application/json" \
  -d '[
    {
      "taskType": "textInference",
      "taskUUID": "550e8400-e29b-41d4-a716-446655440000",
      "model": "minimax:m3@0",
      "deliveryMethod": "stream",
      "messages": [{"role": "user", "content": "Tell me a joke"}],
      "settings": {"maxTokens": 512, "temperature": 1.0},
      "includeCost": true
    }
  ]'
```

**JavaScript**:

```javascript
const response = await fetch('https://api.runware.ai/v1', {
  method: 'POST',
  headers: {
    'Authorization': 'Bearer ' + RUNWARE_API_KEY,
    'Content-Type': 'application/json',
  },
  body: JSON.stringify([{
    taskType: 'textInference',
    taskUUID: crypto.randomUUID(),
    model: 'minimax:m3@0',
    deliveryMethod: 'stream',
    messages: [{ role: 'user', content: 'Tell me a joke' }],
    settings: { maxTokens: 512, temperature: 1.0 },
  }]),
});

const reader = response.body.getReader();
const decoder = new TextDecoder();
let buffer = '';

while (true) {
  const { done, value } = await reader.read();
  if (done) break;

  buffer += decoder.decode(value, { stream: true });
  const lines = buffer.split('\n');
  buffer = lines.pop();

  for (const line of lines) {
    if (!line.trim() || line.startsWith(':')) continue;
    if (line === 'data: [DONE]') return;

    const json = JSON.parse(line.replace('data: ', ''));

    if (json.errors) {
      console.error(json.errors[0].message);
      return;
    }

    const text = json.delta?.text;
    if (text) process.stdout.write(text);
  }
}
```

**Python**:

```python
import json
import uuid
import httpx

response = httpx.post(
    'https://api.runware.ai/v1',
    headers={
        'Authorization': f'Bearer {RUNWARE_API_KEY}',
        'Content-Type': 'application/json',
    },
    json=[{
        'taskType': 'textInference',
        'taskUUID': str(uuid.uuid4()),
        'model': 'minimax:m3@0',
        'deliveryMethod': 'stream',
        'messages': [{'role': 'user', 'content': 'Tell me a joke'}],
        'settings': {'maxTokens': 512, 'temperature': 1.0},
    }],
    timeout=None,
)

for line in response.iter_lines():
    if not line or line.startswith(':'):
        continue
    if line == 'data: [DONE]':
        break

    data = json.loads(line.removeprefix('data: '))

    if 'errors' in data:
        raise Exception(data['errors'][0]['message'])

    text = data.get('delta', {}).get('text', '')
    if text:
        print(text, end='', flush=True)
```

## Best practices

- **Buffer by line, not by byte**. Network chunks may split a JSON event across multiple reads. Accumulate data in a buffer and process complete lines only.
- **Handle `[DONE]` explicitly**. Always check for the `data: [DONE]` sentinel before attempting to parse JSON. Treating it as JSON will cause a parse error.
- **Separate reasoning from content**. If you're working with reasoning models, track whether the stream is currently delivering `delta.reasoningContent` or `delta.text` and route them accordingly.
- **Implement timeouts**. Set a reasonable timeout for the overall stream connection. If no events arrive within your timeout window, close the connection and retry.
- **Use the Fetch API for browser clients**. The browser's native `EventSource` API only supports GET requests. Since text inference uses POST, use the Fetch API with `ReadableStream` instead.

---

## Webhooks

- **URL:** https://runware.ai/docs/models-api/webhooks
- **Description:** Receive real-time notifications when your tasks complete using webhooks. Learn how to configure, secure, and handle webhook deliveries from Runware.

## Introduction

Webhooks deliver an HTTP POST the moment a generation task completes, **so nothing has to poll for the result**. Runware sends the complete response to the URL you name.

They earn their place on **long-running work like video generation**, on batches whose items finish at different times, and wherever another system has to react the moment a result exists.

For an alternative approach using client-side polling, see [Task Polling](https://runware.ai/docs/models-api/task-polling.md).

## How it works

You provide a webhook URL when submitting a task. Runware processes the request asynchronously and POSTs the complete task response as JSON when it completes. **Your endpoint must answer with a 2xx status code to confirm receipt**, or delivery is retried automatically (see [Retry behavior](https://runware.ai/docs/models-api/webhooks#retry-behavior)).

In a batch, **each completed item triggers its own webhook call** as it becomes available.

## Configuration

Include the `webhookURL` parameter in your API request:

**TypeScript**:

```typescript
import { createClient } from '@runware/sdk'

const client = await createClient({ apiKey: process.env.RUNWARE_API_KEY })

const [result] = await client.run({
  model: 'bfl:flux@3-image-klein',
  positivePrompt: 'a serene landscape',
  width: 1024,
  height: 1024,
  webhookURL: 'https://api.example.com/webhooks/runware'
})
```

**Python**:

```python
import asyncio
import os

from runware import Runware

async def main():
    async with Runware(api_key=os.environ["RUNWARE_API_KEY"]) as client:
        results = await client.run({
            "model": "bfl:flux@3-image-klein",
            "positivePrompt": "a serene landscape",
            "width": 1024,
            "height": 1024,
            "webhookURL": "https://api.example.com/webhooks/runware"
        })

asyncio.run(main())
```

**cURL**:

```bash
curl https://api.runware.ai/v1 \
  -H "Authorization: Bearer $RUNWARE_API_KEY" \
  -H "Content-Type: application/json" \
  -d '[
    {
      "taskType": "imageInference",
      "taskUUID": "a770f077-f413-47de-9dac-be0b26a35da6",
      "model": "bfl:flux@3-image-klein",
      "positivePrompt": "a serene landscape",
      "width": 1024,
      "height": 1024,
      "webhookURL": "https://api.example.com/webhooks/runware"
    }
  ]'
```

**CLI**:

```bash
runware run bfl:flux@3-image-klein \
  positivePrompt="a serene landscape" \
  width=1024 \
  height=1024 \
  webhookURL=https://api.example.com/webhooks/runware
```

**JSON**:

```json
{
  "taskType": "imageInference",
  "taskUUID": "a770f077-f413-47de-9dac-be0b26a35da6",
  "model": "bfl:flux@3-image-klein",
  "positivePrompt": "a serene landscape",
  "width": 1024,
  "height": 1024,
  "webhookURL": "https://api.example.com/webhooks/runware"
}
```

### Authentication

**Webhooks authenticate through URL parameters.** Put a token or your own tracking parameters directly in the webhook URL:

**Authentication token**:

```text
https://api.example.com/webhooks/runware?token=your_auth_token
```

**Custom parameters**:

```text
https://api.example.com/webhooks/runware?projectId=proj_789&userId=12345
```

> [!WARNING]
> Always use HTTPS for webhook URLs to ensure data transmission is encrypted. Validate authentication parameters in your endpoint before processing webhook data.

## Receiving notifications

The webhook POST body is the complete JSON response for your task. **The structure matches the standard API response for that task type**, with the result inside a `data` array:

```json
{
  "data": [
    {
      "taskType": "imageInference",
      "taskUUID": "a770f077-f413-47de-9dac-be0b26a35da6",
      "imageUUID": "550e8400-e29b-41d4-a716-446655440000",
      "imageURL": "https://im.runware.ai/image/os/a14d18/ws/2/ii/550e8400-e29b-41d4-a716-446655440000.jpg"
    }
  ]
}
```

A task that fails delivers an `errors` array instead of `data`, in the same shape as an [error response](https://runware.ai/docs/models-api/errors.md).

## Building your endpoint

Your endpoint must answer with a status code between 200 and 299 to confirm receipt, **ideally within 5 seconds**. **Store the delivery before you answer, and do the work afterwards.** Delivery stops at the first 2xx, so a result that only lived in memory is gone if your process stops after the 200.

Store one row per result, and one per failure, since a failed task delivers `errors` instead of `data`. Each row stays pending until its work succeeds, so work that fails or is cut short by a restart runs again from the stored row.

**Node.js (Express)**:

```javascript
const express = require('express');
const app = express();

app.use(express.json());

app.post('/webhooks/runware', async (req, res) => {
  if (req.query.token !== process.env.WEBHOOK_TOKEN) {
    return res.status(401).send('Unauthorized');
  }

  for (const item of req.body.data ?? []) {
    const resultUUID = item.imageUUID ?? item.videoUUID ?? item.audioUUID;
    await db.savePending(`${item.taskUUID}:${resultUUID}`, 'result', item);
  }
  for (const error of req.body.errors ?? []) {
    await db.savePending(`${error.taskUUID}:error`, 'error', error);
  }

  res.status(200).send('OK');

  processPending().catch(console.error);
});

async function processPending() {
  for (const row of await db.pendingRows()) {
    if (row.kind === 'error') {
      console.error('Task failed:', row.payload.taskUUID, row.payload.code);
      // Handle the failure...
    } else {
      console.log('Task completed:', row.payload.taskUUID);
      // Handle the result...
    }
    await db.markDone(row.key);
  }
}

app.listen(3000);
```

**Python (Flask)**:

```python
from flask import Flask, request
import os

app = Flask(__name__)

@app.route('/webhooks/runware', methods=['POST'])
def webhook():
    if request.args.get('token') != os.environ.get('WEBHOOK_TOKEN'):
        return 'Unauthorized', 401

    body = request.json
    for item in body.get('data', []):
        result_uuid = item.get('imageUUID') or item.get('videoUUID') or item.get('audioUUID')
        db.save_pending(f"{item['taskUUID']}:{result_uuid}", 'result', item)
    for error in body.get('errors', []):
        db.save_pending(f"{error['taskUUID']}:error", 'error', error)

    return 'OK', 200

# Run from a background worker, not in the request
def process_pending():
    for row in db.pending_rows():
        if row.kind == 'error':
            print(f"Task failed: {row.payload['taskUUID']} {row.payload['code']}")
            # Handle the failure...
        else:
            print(f"Task completed: {row.payload['taskUUID']}")
            # Handle the result...
        db.mark_done(row.key)

if __name__ == '__main__':
    app.run(port=3000)
```

**PHP**:

```php
<?php
if ($_GET['token'] !== getenv('WEBHOOK_TOKEN')) {
    http_response_code(401);
    exit('Unauthorized');
}

$body = json_decode(file_get_contents('php://input'), true);
foreach ($body['data'] ?? [] as $item) {
    $resultUUID = $item['imageUUID'] ?? $item['videoUUID'] ?? $item['audioUUID'];
    $db->savePending("{$item['taskUUID']}:{$resultUUID}", 'result', $item);
}
foreach ($body['errors'] ?? [] as $error) {
    $db->savePending("{$error['taskUUID']}:error", 'error', $error);
}

http_response_code(200);
echo 'OK';

// Run from a background worker or a cron job, not in the request
function processPending($db) {
    foreach ($db->pendingRows() as $row) {
        if ($row['kind'] === 'error') {
            error_log("Task failed: {$row['payload']['taskUUID']} {$row['payload']['code']}");
            // Handle the failure...
        } else {
            error_log("Task completed: {$row['payload']['taskUUID']}");
            // Handle the result...
        }
        $db->markDone($row['key']);
    }
}
```

## Retry behavior

A failed delivery is **retried with exponential backoff**. The first retry happens after 250ms and each one doubles the previous delay, up to a maximum of 8 seconds. Random jitter of up to 20% keeps simultaneous retries from colliding, and **retries stop as soon as a 2xx arrives**.

Example retry timing: 250ms, 500ms, 1s, 2s, 4s, then 8s for subsequent attempts.

## Testing locally

For local development, use ngrok to expose your local server:

```bash
# Start your local server
npm start

# In another terminal, start ngrok
ngrok http 3000

# Use the ngrok URL as your webhook
https://abc123.ngrok.io/webhooks/runware
```

You can also simulate webhook delivery with curl:

```bash
curl -X POST "http://localhost:3000/webhooks/runware?token=test" \
-H "Content-Type: application/json" \
-d '{"data":[{"taskType":"imageInference","taskUUID":"test-uuid","imageUUID":"test-image-uuid"}]}'
```

## Handling duplicates

**A webhook can arrive more than once**, from a network problem or a retry. The rows from [Building your endpoint](https://runware.ai/docs/models-api/webhooks#building-your-endpoint) recognize a repeat by their key: the `taskUUID` together with the result's own UUID (`imageUUID`, `videoUUID` or `audioUUID`), or with `error` for a failure. When a task asks for more than one result with `numberResults`, each result arrives in its own call with the same `taskUUID`, so a key on `taskUUID` alone keeps the first result and drops the rest.

Keep the rows in your database rather than in memory, so a retry that reaches another instance or arrives after a restart is still recognized. With the key as primary key, a repeat's insert meets the stored row and leaves it as it is:

```sql
CREATE TABLE runware_deliveries (
key     text PRIMARY KEY,
kind    text NOT NULL,
payload jsonb NOT NULL,
done    boolean NOT NULL DEFAULT false
);

-- savePending
INSERT INTO runware_deliveries (key, kind, payload)
VALUES ($1, $2, $3)
ON CONFLICT (key) DO NOTHING;

-- pendingRows
SELECT key, kind, payload FROM runware_deliveries WHERE NOT done;

-- markDone
UPDATE runware_deliveries SET done = true WHERE key = $1;
```

## Troubleshooting

If nothing arrives, check that **your endpoint is publicly reachable and answering with 2xx**. Look for the incoming requests in your server logs, and confirm the SSL certificate is valid on an HTTPS endpoint. In local development, ngrok gives you a reachable URL.

If your endpoint times out, store the delivery, return the 200 and move the heavy work to a background job. **Delivery counts as successful only when a 2xx arrives inside the timeout window.**

---

## Zero Data Retention

- **URL:** https://runware.ai/docs/models-api/zero-data-retention
- **Description:** What Runware keeps and deletes when Zero Data Retention is enabled on your organization, which models it covers, and how to work with outputs that expire.

## Introduction

Zero Data Retention (ZDR) is an **organization-level option for enterprise accounts**. When it is on, Runware processes your prompts and input media to run each request and **keeps none of that content afterwards**. Generated outputs stay available only until their TTL expires.

ZDR is enabled per organization by our team and **applies from the moment it is turned on**. Requests processed before that keep the retention they had.

## What is retained

**Only the data needed to bill and operate the service is kept.** Everything you send is discarded, and everything a model generates is deleted once its `ttl` expires.

| Data | Retention |
| --- | --- |
| **Prompts and text generations** | Not retained. Processed in memory for the duration of the request. |
| **Input media** | Not retained. This covers input and reference images, masks, video frames and audio. |
| **Generated media** | Deleted when the `ttl` of the request expires, 60 seconds by default. |
| **Technical metadata** | Retained for billing, debugging, reliability monitoring and security auditing. |
| **Billing records** | Retained as required by tax and accounting law. |
| **Account and authentication data** | Retained for the life of the account plus any statutory retention period. |

For language models with prompt caching, part of a prompt and its **KV cache can stay in memory** between requests. That cache is never written to disk, is evicted automatically, and is discarded when the replica restarts.

**Runware never uses data sent through the API to train or improve models**, with or without ZDR.

## Covered models

For image, video, audio and 3D, ZDR covers three groups of models:

- **Runware-hosted models**, marked **Runware Optimized** in the [model catalog](https://runware.ai/models).
- **Community and user-uploaded models**, which run on the same infrastructure as the hosted ones.
- **Models from providers with a ZDR agreement**: Black Forest Labs, Google, HeyGen, Ideogram, Kling AI, Lightricks, MiniMax, Recraft (except the four Recraft V4 Styles models), Topaz Labs and xAI.

For text, ZDR covers these language models:

- [DeepSeek-V4-Flash-0731](https://runware.ai/docs/models/deepseek-v4-flash.md)
- [DeepSeek-V4-Pro-0813](https://runware.ai/docs/models/deepseek-v4-pro.md)
- [DeepSeek-V4.1-Flash](https://runware.ai/docs/models/deepseek-v4-1-flash.md)
- [DeepSeek-V4.1-Flash-1017](https://runware.ai/docs/models/deepseek-v4-1-flash-1017.md)
- [Gemma 4 31B](https://runware.ai/docs/models/google-gemma-4-31b.md)
- [GLM-5.2](https://runware.ai/docs/models/zai-glm-5-2.md)
- [GLM-5.3](https://runware.ai/docs/models/zai-glm-5-3.md)
- [GLM-5.3-Flash](https://runware.ai/docs/models/zai-glm-5-3-flash.md)
- [gpt-oss-safeguard-20b](https://runware.ai/docs/models/openai-gpt-oss-safeguard-20b.md)
- [Kimi K3](https://runware.ai/docs/models/moonshotai-kimi-k3.md)
- [Kimi K3.1 Pro](https://runware.ai/docs/models/moonshotai-kimi-k3-1-pro.md)
- [Shieldstral 1.0 3B](https://runware.ai/docs/models/mistralai-shieldstral-1-0-3b.md)

Any other model is **not covered by ZDR today**, even when your organization has it enabled. For language models this is enforced: **a request for a model outside the list is rejected**, and the model list returned to your organization shows only the covered ones. Coverage for models served by other providers depends on an agreement with each provider, and **more models can be added on request**. If the model you need is not listed, [contact Sales](https://runware.ai/contact-sales) to ask about it.

### Provider terms

When a provider runs the model, **the provider's own ZDR terms apply to the copy it handles**. Runware's side of the request follows the table above in every case. Some providers keep part of the data for a limited time or under specific conditions.

| Provider | What it keeps |
| --- | --- |
| **Google** | Requests it flags as fraudulent. |
| **HeyGen** | Request data for 24 hours. |
| **Ideogram** | Request data for 30 minutes. |
| **Kling AI** | Request data for 1 hour, and data it may keep for a limited time for abuse, safety or legal purposes. |
| **MiniMax** | Requests it identifies as a security threat. |
| **Recraft** | Request metadata, such as the operation, the model and the size of each result. Not the prompts, the images or the outputs. |
| **Topaz Labs** | Request data for 1 hour, data it keeps for legal process or fraud and abuse investigations, and content flagged as child sexual abuse material, which it retains and reports. |

## Working with outputs

Without ZDR, output URLs stay available for 7 days. With ZDR, **the file behind an output URL is deleted when the `ttl` expires**. The default is 60 seconds, and you can set a longer one with the `ttl` parameter of each request. Download the result before it expires.

**Asynchronous requests** follow the same clock. `getResponse` keeps returning the finished task after the `ttl` expires, but the URL in it no longer resolves, so poll and download within the window. **Webhooks** deliver the result as soon as it is ready, and the same deadline applies to the URL they carry.

To skip the URL entirely, request `base64Data` or `dataURI` as the `outputType`. **The output comes back inside the response and no file is stored**, so there is nothing to fetch or expire.

## What changes in the dashboard

The usage log keeps the metadata of each task, such as its UUID, model, date and cost. **Request and response payloads are not stored**, so the log can't show what you sent and **reusing a past request is not available**. The Playground still generates, but past generations are not saved.

## Enabling ZDR

ZDR is enabled per organization on request. [Contact Sales](https://runware.ai/contact-sales) to turn it on for yours.

---

## Content Safety

- **URL:** https://runware.ai/docs/models-api/content-safety
- **Description:** The checks a request can go through for unsafe content: before generation, on the generated output, at third-party providers, and for content involving minors.

## Introduction

A request can be checked for unsafe content at four points. **Two of them are options you set per request** in the `safety` object: `blockContent` checks what you send before anything is generated, and `checkContent` checks what the model generated. **The other two always apply**: a third-party provider can reject a request under its own policy, and content involving minors is blocked on every request.

| Check | When it runs | What it checks | When something is flagged |
| --- | --- | --- | --- |
| `blockContent` | Before generation | The text and input images of your request | The request fails with `rejectedContent`, or `sensitiveContentDetected` on models with legacy codes, and is not charged |
| `checkContent` | After generation | The generated image or video | The result includes `NSFWContent: true` |
| Provider moderation | At the provider | Whatever the provider's policy covers | The task fails with `invalidProviderContent` and is not charged |
| Content involving minors | On every image, video and audio task | The content of the task | The result is withheld and the task fails with `sensitiveContentDetected` |

## Blocking content before generation

Set `safety.blockContent` to `true` to have **the text and input images of a request moderated** before the task starts. A flagged request is **rejected before any model runs**, so there is no output and no charge. The option is available on every image and video model.

**Request**:

```json
[
  {
    "taskType": "imageInference",
    "taskUUID": "a770f077-f413-47de-9dac-be0b26a35da6",
    "model": "google:gemini-nano-banana@3",
    "positivePrompt": "a red car parked on a quiet street",
    "width": 1024,
    "height": 1024,
    "safety": {
      "blockContent": true
    }
  }
]
```

### What is moderated

- **Text.** The prompt and any other text the model receives, such as a speech script or a text setting under `providerSettings`. Text that tells the model what to avoid, such as `negativePrompt`, is not moderated.
- **Input images** in any parameter that takes one, such as reference images or frame images. An image sent by URL, by media storage UUID or as base64 is moderated the same way.
- **Input videos, audio and documents** are not moderated. A request that includes them is checked on its text and images only.

Content is flagged for **sexual content, sexual content involving minors and graphic violence**. Moderation adds **about a second** before the task starts, and 2 to 4 seconds when the request includes input images.

### Errors

Models that use the [error codes](https://runware.ai/docs/models-api/errors.md#error-codes) answer with codes from that set, and the rest with the legacy code each entry names. On those models a `parameter` inside a list writes the index after a dot, as in `inputs.referenceImages.1`, where legacy codes write `inputs.referenceImages[1]`.

- `rejectedContent`: Something in the request was flagged. `parameter` gives the field, such as `positivePrompt`, `speech.text` or `inputs.referenceImages.1`. Legacy code: `sensitiveContentDetected`.
- `unreachableMedia`: An input image could not be downloaded or decoded, so it could not be moderated. `parameter` gives the field. Legacy code: `failedToTransferImage`.
- `invalidMedia`: An input file is not an image, or is an image that moderation cannot read, such as an SVG. `parameter` gives the field. Legacy code: `failedToTransferImage`.
- `unavailableProvider` (retryable): Moderation could not reach a verdict, so the request was not processed. Legacy code: `temporarilyUnavailable`.
- `invalidArrayCount`: The task has more than 100 input images or 1,000 text values. Every model answers with this code.

**Error**:

```json
{
  "data": [],
  "errors": [
    {
      "code": "rejectedContent",
      "message": "The content was refused by moderation.",
      "parameter": "positivePrompt",
      "retryable": false,
      "taskUUID": "a770f077-f413-47de-9dac-be0b26a35da6",
      "taskType": "imageInference"
    }
  ]
}
```

## Checking generated content

Set `safety.checkContent` to `true` to **check what the model generated**. Each result then includes `NSFWContent`, which is `true` when the output was flagged. The check **makes generation take longer and adds a small charge** on top of the generation cost.

**Response**:

```json
{
  "data": [
    {
      "taskType": "imageInference",
      "taskUUID": "a770f077-f413-47de-9dac-be0b26a35da6",
      "imageUUID": "8b3965e7-197c-4217-98de-d60f088450c6",
      "imageURL": "https://im.runware.ai/image/os/a02d21/ws/3/ii/8b3965e7-197c-4217-98de-d60f088450c6.jpg",
      "seed": 1539788978,
      "NSFWContent": false,
      "cost": 0.013
    }
  ]
}
```

For video, `safety.mode` sets how much of the output is checked. `fast` checks **key frames** and is the default, and `full` checks **every frame**. `mode` is only accepted together with `checkContent: true`.

## Provider moderation

Third-party providers run **their own moderation** on the models they serve, whatever you set in `safety`. Each provider decides what it rejects, so the same request can **pass on one model and fail on another**. A provider can reject the request itself or the content it generated.

A rejected task fails with `invalidProviderContent`, and the message includes the provider's name. As with any failed task, **it is not charged**. Content that `blockContent` flags is rejected **before the request reaches the provider**.

## Content involving minors

Every image, video and audio task is checked for **sexual content involving minors**, whatever the `safety` settings say. When it is detected, **the result is withheld** and the task fails with `sensitiveContentDetected`. This check can't be turned off.

---

## Content Marking

- **URL:** https://runware.ai/docs/models-api/content-marking
- **Description:** How Runware marks generated images, video and audio as AI-generated with C2PA Content Credentials and an invisible watermark, and how to verify a marked file.

## Introduction

Content Marking adds two machine-readable marks to the images, video and audio Runware generates, and both identify the file as AI-generated. **A C2PA manifest**, also known as Content Credentials, is signed metadata stored inside the file. **An invisible watermark** is embedded in the pixels or the sound itself, and stays in the content when the metadata is removed.

Turn it on when your product has to **mark its outputs as AI-generated**, for example under Article 50 of the EU AI Act.

## Turning it on

Content Marking is a **workspace setting**, off by default. An owner or admin turns on Content Marking (C2PA) in the [workspace settings](https://runware.ai/settings/workspace), and from then on **every API request of the workspace is marked**.

For now, if marking fails, **the output is still delivered without marks**. If you rely on every output being marked, check the files you receive.

Generations in the Playground are **always marked**, whatever the workspace setting says.

## What a marked file includes

The manifest is **signed by Runware** and declares the content as AI-generated with an IPTC digital source type: `trainedAlgorithmicMedia` when the output was generated from a prompt, and `compositeWithTrainedAlgorithmicMedia` when it was made from your own media, such as an edit or an upscale. It also records when the file was marked, which watermark it has and a provenance ID. It holds **no prompt, account, model or provider**. Runware keeps the link between the provenance ID and the account and task that made the file for 12 months.

The watermark **depends on the media type**: TrustMark (variant Q) for images, PixelSeal for video and AudioSeal for audio. In images and video, **the watermark encodes the same provenance ID**. The audio watermark has no ID.

### Provider manifests

Some providers sign the files their models generate with their own C2PA manifest. Runware **keeps that manifest inside its own** as the parent ingredient, so a C2PA viewer shows the provider's original with Runware's marking on top.

## Formats

Each format gets the layers it can hold. **WEBM, OGG and raw PCM can't store a C2PA manifest**, so they have only the watermark, and SVG has only the manifest.

| Output | Manifest | Watermark |
| --- | --- | --- |
| **JPEG, PNG and WEBP images** | Yes | TrustMark |
| **SVG images** | Yes | None |
| **MP4 and MOV video** | Yes | PixelSeal |
| **WEBM video** | None | PixelSeal |
| **WAV, MP3 and FLAC audio** | Yes | AudioSeal |
| **OGG and raw PCM audio** | None | AudioSeal |

Two kinds of image get **the manifest without a watermark**: images under 150 pixels on the short side, which are too small to hold one, and images where the watermark can't be read back after embedding it, such as very dark or noisy ones. The manifest lists every watermark applied, so **a manifest that lists none** means the file has no watermark.

In video, **the watermark is in the frames**. The audio track has no watermark.

### Outputs that aren't marked

These outputs are **delivered without marks**, whatever the workspace setting:

- Text from language models.
- 3D models.
- Captions generated from an image.
- Background removal and masks.
- ControlNet preprocessing.
- Video with more pixels per frame than 8K (7680 × 4320).

## Effect on the file

Marking **re-encodes the file** and adds a few kilobytes of manifest, so its size and hash differ from the unmarked output. Some metadata, such as tags in audio and video files, is not kept. It also **adds processing time** before the output is delivered, a short delay for images and audio and a longer one for video, which grows with its length and resolution.

After delivery, **editing or re-saving the file usually drops the manifest**, because most tools don't carry C2PA forward. **The watermark survives** re-encoding, resizing and format changes, although heavy edits can remove it. If you sign the file with your own C2PA tool, add Runware's manifest as the parent ingredient to keep it in the chain.

## Verifying a file

**Any C2PA tool can read the manifest**, such as the [C2PA viewer](https://c2paviewer.com) in a browser or [c2patool](https://github.com/contentauth/c2patool) on the command line. It shows Runware as the signer, the digital source type and, when there is one, the provider's manifest inside.

**The image watermark** can be read with Adobe's open-source [TrustMark](https://github.com/adobe/trustmark) library, installed with `pip install trustmark`. Decode with variant Q in binary mode:

**Reading the image watermark**:

```python
from PIL import Image
from trustmark import TrustMark

tm = TrustMark(verbose=False, model_type='Q')
image = Image.open('output.jpg').convert('RGB')
bits, found, schema = tm.decode(image, MODE='binary')

print(found, bits)
```

`found` is `True` when the image has a watermark, and `bits` is the provenance ID, the same one recorded in the manifest's `com.adobe.trustmark.Q` soft-binding assertion.

Video and audio watermarks have **no public detector**. To check one, [contact us](https://runware.ai/contact?topic=technical-support) with the file.

---

## Model Search API

- **URL:** https://runware.ai/docs/models-api/model-search
- **Description:** Search and discover AI models available in the Runware platform. Filter and find the right model for your generation tasks.

## Introduction

The Model Search API finds models on the Runware platform across two sources: **official models**, which Runware integrates and maintains in its catalog, and **community models**, published by other users and including the private models of your organization. Set `source` to search one of them, or leave it out to search both.

Models discovered through this API can be used immediately in generation tasks **by referencing their AIR identifiers**. This enables dynamic model selection in applications and helps discover new models for specific use cases.

The `search` term matches **model names, descriptions and AIR identifiers**. Filters narrow the results by category, architecture, capabilities and visibility, and they can be combined. Results come back paginated, **20 models per page by default**, controlled by the `limit` and `offset` parameters.

## Request

The Runware API always accepts an array of objects as input, where each object represents a **specific task to be performed**. The structure of the object varies depending on the type of the task. For this section, we will focus on the parameters related to the **model search task**.

The following JSON snippet shows the basic structure of a request object.

**TypeScript**:

```typescript
import { createClient } from '@runware/sdk'

const client = await createClient({ apiKey: process.env.RUNWARE_API_KEY })

const result = await client.modelSearch({
  search: 'realistic',
  source: 'community',
  category: 'checkpoint',
  architecture: 'sdxl',
  visibility: 'public',
  offset: 0,
  limit: 20
})
```

**Python**:

```python
import asyncio
import os

from runware import Runware

async def main():
    async with Runware(api_key=os.environ["RUNWARE_API_KEY"]) as client:
        result = await client.model_search({
            "search": "realistic",
            "source": "community",
            "category": "checkpoint",
            "architecture": "sdxl",
            "visibility": "public",
            "offset": 0,
            "limit": 20
        })

asyncio.run(main())
```

**cURL**:

```bash
curl https://api.runware.ai/v1 \
  -H "Authorization: Bearer $RUNWARE_API_KEY" \
  -H "Content-Type: application/json" \
  -d '[
    {
      "taskType": "modelSearch",
      "taskUUID": "50836053-a0ee-4cf5-b9d6-ae7c5d140ada",
      "search": "realistic",
      "source": "community",
      "category": "checkpoint",
      "architecture": "sdxl",
      "visibility": "public",
      "offset": 0,
      "limit": 20
    }
  ]'
```

**CLI**:

```bash
runware model search \
  -q realistic \
  --source community \
  --category checkpoint \
  --architecture sdxl \
  --visibility public \
  --offset 0 \
  --limit 20
```

**JSON**:

```json
{
  "taskType": "modelSearch",
  "taskUUID": "50836053-a0ee-4cf5-b9d6-ae7c5d140ada",
  "search": "realistic",
  "source": "community",
  "category": "checkpoint",
  "architecture": "sdxl",
  "visibility": "public",
  "offset": 0,
  "limit": 20
}
```

---

### [taskType](https://runware.ai/docs/models-api/model-search#request-tasktype)

- **Type**: `string`
- **Required**: true
- **Value**: `modelSearch`

Identifier for the type of task being performed.

### [taskUUID](https://runware.ai/docs/models-api/model-search#request-taskuuid)

- **Type**: `string`
- **Required**: true
- **Format**: `UUID v4`

UUID v4 identifier for tracking tasks and matching async responses. Must be unique per task.

### [search](https://runware.ai/docs/models-api/model-search#request-search)

- **Type**: `string`
- **Min**: `2`
- **Max**: `48`

Search query to find models by name, description or AIR ID.

### [source](https://runware.ai/docs/models-api/model-search#request-source)

- **Type**: `string`

Filter by model source.

**Allowed values**: `official` `community`

### [category](https://runware.ai/docs/models-api/model-search#request-category)

- **Type**: `string`

Filter models by category.

**Allowed values**: `checkpoint` `lora` `lycoris` `vae` `embeddings`

### [architecture](https://runware.ai/docs/models-api/model-search#request-architecture)

- **Type**: `string`

Filter by model architecture, such as `flux-1-dev`.

### [capabilities](https://runware.ai/docs/models-api/model-search#request-capabilities)

- **Type**: `array of strings`

Filter by model capabilities.

### [visibility](https://runware.ai/docs/models-api/model-search#request-visibility)

- **Type**: `string`

Filter by visibility status.

**Allowed values**: `public` `private` `favorite` `owned`

### [limit](https://runware.ai/docs/models-api/model-search#request-limit)

- **Type**: `integer`
- **Min**: `1`
- **Max**: `100`
- **Default**: `20`

Maximum number of results to return.

### [offset](https://runware.ai/docs/models-api/model-search#request-offset)

- **Type**: `integer`
- **Min**: `0`
- **Max**: `10000`
- **Default**: `0`

Number of results to skip for pagination.

### [sort](https://runware.ai/docs/models-api/model-search#request-sort)

- **Type**: `string`

Sort order for results. A bare field name sorts ascending and a `-` prefix sorts descending, except `popularity`, whose bare value is already descending (most popular first). `_score` sorts by search relevance and has no descending form. Defaults to `_score` when `search` is non-empty, and to `popularity` otherwise.

**Allowed values**: `_score` `popularity` `-popularity` `name` `-name` `addedUnixTimestamp` `-addedUnixTimestamp` `updatedDateUnixTimestamp` `-updatedDateUnixTimestamp`

## Response

Results will be delivered in the format below.

```json
{
  "data": [
    {
      "results": [
        {
          "name": "PhotoRealistic XL",
          "air": "civitai:249421@281440",
          "tags": [
            "character",
            "photorealistic",
            "female",
            "woman",
            "game character",
            "realistic"
          ],
          "heroImage": "https://mim.runware.ai/r/67c740b04a627-800x824.jpg",
          "category": "checkpoint",
          "private": false,
          "version": "PhotoRealistic D XL",
          "architecture": "sdxl",
          "capabilities": [
            "form:checkpoint",
            "io:text-to-image",
            "io:image-to-image"
          ],
          "addedUnixTimestamp": 1705363501,
          "updatedDateUnixTimestamp": 1705363588,
          "source": "community",
          "type": "base",
          "defaultWidth": 1024,
          "defaultHeight": 1024,
          "defaultSteps": 20,
          "defaultScheduler": "Default",
          "defaultCFG": 7.5,
          "defaultStrength": 0.8
        }
      ],
      "taskUUID": "50836053-a0ee-4cf5-b9d6-ae7c5d140ada",
      "taskType": "modelSearch",
      "totalResults": 163
    }
  ]
}
```

---

### [taskType](https://runware.ai/docs/models-api/model-search#response-tasktype)

- **Type**: `string`
- **Required**: true
- **Value**: `modelSearch`

Identifier for the type of task this response belongs to.

### [taskUUID](https://runware.ai/docs/models-api/model-search#response-taskuuid)

- **Type**: `string`
- **Required**: true
- **Format**: `UUID v4`

UUID v4 identifier echoed from the original request, used to match async responses to their tasks.

### [totalResults](https://runware.ai/docs/models-api/model-search#response-totalresults)

- **Type**: `integer`
- **Required**: true
- **Min**: `0`

Total number of models matching the search criteria.

### [results](https://runware.ai/docs/models-api/model-search#response-results)

- **Path**: `results.air`
- **Type**: `array of objects (31 properties)`
- **Required**: true

List of models found.

#### [air](https://runware.ai/docs/models-api/model-search#response-results-air)

- **Path**: `results.air`
- **Type**: `string`
- **Required**: true

Artificial Intelligence Resource identifier.

#### [name](https://runware.ai/docs/models-api/model-search#response-results-name)

- **Path**: `results.name`
- **Type**: `string`
- **Required**: true

Model name.

#### [category](https://runware.ai/docs/models-api/model-search#response-results-category)

- **Path**: `results.category`
- **Type**: `string`
- **Required**: true

Model category.

**Possible values**: `checkpoint` `lora` `lycoris` `vae` `embeddings`

#### [architecture](https://runware.ai/docs/models-api/model-search#response-results-architecture)

- **Path**: `results.architecture`
- **Type**: `string | null`
- **Required**: true

Model architecture.

#### [capabilities](https://runware.ai/docs/models-api/model-search#response-results-capabilities)

- **Path**: `results.capabilities`
- **Type**: `array of strings`
- **Required**: true

Model capabilities.

#### [source](https://runware.ai/docs/models-api/model-search#response-results-source)

- **Path**: `results.source`
- **Type**: `string`
- **Required**: true

Model source.

**Possible values**: `official` `community`

#### [heroImage](https://runware.ai/docs/models-api/model-search#response-results-heroimage)

- **Path**: `results.heroImage`
- **Type**: `string | null`
- **Required**: true
- **Format**: `uri`

Representative image URL.

#### [private](https://runware.ai/docs/models-api/model-search#response-results-private)

- **Path**: `results.private`
- **Type**: `boolean`
- **Required**: true

Whether the model is private.

#### [isFavorite](https://runware.ai/docs/models-api/model-search#response-results-isfavorite)

- **Path**: `results.isFavorite`
- **Type**: `boolean`

Whether the model is favorited.

#### [provider](https://runware.ai/docs/models-api/model-search#response-results-provider)

- **Path**: `results.provider`
- **Type**: `string`

Model provider.

#### [shortDescription](https://runware.ai/docs/models-api/model-search#response-results-shortdescription)

- **Path**: `results.shortDescription`
- **Type**: `string`

Short description.

#### [positiveTriggerWords](https://runware.ai/docs/models-api/model-search#response-results-positivetriggerwords)

- **Path**: `results.positiveTriggerWords`
- **Type**: `string`

Positive trigger words.

#### [negativeTriggerWords](https://runware.ai/docs/models-api/model-search#response-results-negativetriggerwords)

- **Path**: `results.negativeTriggerWords`
- **Type**: `string`

Negative trigger words.

#### [comment](https://runware.ai/docs/models-api/model-search#response-results-comment)

- **Path**: `results.comment`
- **Type**: `string`

Additional comments or notes.

#### [type](https://runware.ai/docs/models-api/model-search#response-results-type)

- **Path**: `results.type`
- **Type**: `string`

Checkpoint type.

**Possible values**: `base` `inpainting` `refiner` `pix2pix`

#### [version](https://runware.ai/docs/models-api/model-search#response-results-version)

- **Path**: `results.version`
- **Type**: `string`

Version of the model.

#### [tags](https://runware.ai/docs/models-api/model-search#response-results-tags)

- **Path**: `results.tags`
- **Type**: `array of strings`

Tags associated with the model.

#### [addedUnixTimestamp](https://runware.ai/docs/models-api/model-search#response-results-addedunixtimestamp)

- **Path**: `results.addedUnixTimestamp`
- **Type**: `integer`
- **Min**: `0`

Unix timestamp of when the model was added.

#### [updatedDateUnixTimestamp](https://runware.ai/docs/models-api/model-search#response-results-updateddateunixtimestamp)

- **Path**: `results.updatedDateUnixTimestamp`
- **Type**: `integer`
- **Min**: `0`

Unix timestamp of when the model was last updated.

#### [floatingPoint](https://runware.ai/docs/models-api/model-search#response-results-floatingpoint)

- **Path**: `results.floatingPoint`
- **Type**: `string`

Floating point precision of the model weights.

#### [uniqueIdentifier](https://runware.ai/docs/models-api/model-search#response-results-uniqueidentifier)

- **Path**: `results.uniqueIdentifier`
- **Type**: `string`

Unique identifier for the model.

#### [defaultWidth](https://runware.ai/docs/models-api/model-search#response-results-defaultwidth)

- **Path**: `results.defaultWidth`
- **Type**: `integer | null`

Default output width.

#### [defaultHeight](https://runware.ai/docs/models-api/model-search#response-results-defaultheight)

- **Path**: `results.defaultHeight`
- **Type**: `integer | null`

Default output height.

#### [defaultSteps](https://runware.ai/docs/models-api/model-search#response-results-defaultsteps)

- **Path**: `results.defaultSteps`
- **Type**: `integer`

Default number of inference steps.

#### [defaultCFG](https://runware.ai/docs/models-api/model-search#response-results-defaultcfg)

- **Path**: `results.defaultCFG`
- **Type**: `float`

Default classifier-free guidance scale.

#### [defaultScheduler](https://runware.ai/docs/models-api/model-search#response-results-defaultscheduler)

- **Path**: `results.defaultScheduler`
- **Type**: `string`

Default scheduler.

#### [defaultStrength](https://runware.ai/docs/models-api/model-search#response-results-defaultstrength)

- **Path**: `results.defaultStrength`
- **Type**: `float`

Default strength for img2img.

#### [defaultWeight](https://runware.ai/docs/models-api/model-search#response-results-defaultweight)

- **Path**: `results.defaultWeight`
- **Type**: `float`

Default weight for the model.

#### [defaultFPS](https://runware.ai/docs/models-api/model-search#response-results-defaultfps)

- **Path**: `results.defaultFPS`
- **Type**: `integer`

Default frames per second.

#### [defaultNumberOfFrames](https://runware.ai/docs/models-api/model-search#response-results-defaultnumberofframes)

- **Path**: `results.defaultNumberOfFrames`
- **Type**: `integer`

Default number of frames.

#### [defaultDuration](https://runware.ai/docs/models-api/model-search#response-results-defaultduration)

- **Path**: `results.defaultDuration`
- **Type**: `float`

Default duration in seconds.

---

## Model Router

- **URL:** https://runware.ai/docs/models-api/model-router
- **Description:** Let the model router choose the model for a task, guided by your own priorities, price ceiling and requirements.

## Introduction

Sending `"model": "auto"` asks the model router to **choose the model for you**. The rest of the request does not change: the task type says what you want made, the parameters say how, and the model is the only thing left open.

In place of a model you state **what the output has to be**, in `routing`, and the router reads that as **conditions a model has to satisfy**. A model added to the catalog next month can be chosen for the same request, and a model that is retired does not break it. You describe the result once and never name a model again.

The simplest request states nothing at all and takes the best the catalog has for that task.

## Request

Send the task exactly as you otherwise would, with `auto` in place of an AIR identifier.

**TypeScript**:

```typescript
import { createClient } from '@runware/sdk'

const client = await createClient({ apiKey: process.env.RUNWARE_API_KEY })

const [result] = await client.run<'image'>({
  taskType: 'imageInference',
  model: 'auto',
  positivePrompt: 'a ceramic coffee mug on a marble counter',
  width: 1024,
  height: 1024
})
```

**Python**:

```python
import asyncio
import os

from runware import Runware

async def main():
    async with Runware(api_key=os.environ["RUNWARE_API_KEY"]) as client:
        results = await client.run({
            "taskType": "imageInference",
            "model": "auto",
            "positivePrompt": "a ceramic coffee mug on a marble counter",
            "width": 1024,
            "height": 1024
        })

asyncio.run(main())
```

**cURL**:

```bash
curl https://api.runware.ai/v1 \
  -H "Authorization: Bearer $RUNWARE_API_KEY" \
  -H "Content-Type: application/json" \
  -d '[
    {
      "taskType": "imageInference",
      "taskUUID": "50836053-a0ee-4cf5-b9d6-ae7c5d140ada",
      "model": "auto",
      "positivePrompt": "a ceramic coffee mug on a marble counter",
      "width": 1024,
      "height": 1024
    }
  ]'
```

**CLI**:

```bash
runware run auto \
  --task-type imageInference \
  positivePrompt="a ceramic coffee mug on a marble counter" \
  width=1024 \
  height=1024
```

**JSON**:

```json
{
  "taskType": "imageInference",
  "taskUUID": "50836053-a0ee-4cf5-b9d6-ae7c5d140ada",
  "model": "auto",
  "positivePrompt": "a ceramic coffee mug on a marble counter",
  "width": 1024,
  "height": 1024
}
```

Everything you send is **kept exactly as you sent it**. The router only fills in what you left out, so a width of 1024 stays 1024 and a prompt is never rewritten. A model that cannot accept one of your values is not chosen.

The response has the shape that task always has, and the task runs as soon as a model is chosen. There is nothing to poll and no second request to make.

### Supported task types

| Task type | Task type |
| --- | --- |
| `imageInference` | `caption` |
| `videoInference` | `upscale` |
| `audioInference` | `removeBackground` |
| `textInference` | `vectorize` |
| `3dInference` | `imageMasking` |
| `promptEnhance` | `controlNetPreprocess` |

The router chooses between the models the catalog has for that task, which is anywhere from one to **well over a hundred**. Where the catalog has only one, the request goes to it.

## The routing object

Any model the router has not ruled out **can serve the request**, so the choice between them is made on **measured evidence**: public benchmark scores, run times and price, weighed together. The optional `routing` object changes how they are weighed and what the result has to be.

**TypeScript**:

```typescript
import { createClient } from '@runware/sdk'

const client = await createClient({ apiKey: process.env.RUNWARE_API_KEY })

const [result] = await client.run<'video'>({
  taskType: 'videoInference',
  model: 'auto',
  positivePrompt: 'a drone shot over a harbor at sunrise',
  duration: 5,
  routing: {
    preferences: {
      quality: 5,
      speed: 2,
      cost: 1
    },
    maxPrice: 0.4,
    requirements: 'with audio, 1080p or better'
  }
})
```

**Python**:

```python
import asyncio
import os

from runware import Runware

async def main():
    async with Runware(api_key=os.environ["RUNWARE_API_KEY"]) as client:
        results = await client.run({
            "taskType": "videoInference",
            "model": "auto",
            "positivePrompt": "a drone shot over a harbor at sunrise",
            "duration": 5,
            "routing": {
                "preferences": {
                    "quality": 5,
                    "speed": 2,
                    "cost": 1
                },
                "maxPrice": 0.4,
                "requirements": "with audio, 1080p or better"
            }
        })

asyncio.run(main())
```

**cURL**:

```bash
curl https://api.runware.ai/v1 \
  -H "Authorization: Bearer $RUNWARE_API_KEY" \
  -H "Content-Type: application/json" \
  -d '[
    {
      "taskType": "videoInference",
      "taskUUID": "50836053-a0ee-4cf5-b9d6-ae7c5d140ada",
      "model": "auto",
      "positivePrompt": "a drone shot over a harbor at sunrise",
      "duration": 5,
      "routing": {
        "preferences": {
          "quality": 5,
          "speed": 2,
          "cost": 1
        },
        "maxPrice": 0.4,
        "requirements": "with audio, 1080p or better"
      }
    }
  ]'
```

**CLI**:

```bash
runware run auto \
  --task-type videoInference \
  positivePrompt="a drone shot over a harbor at sunrise" \
  duration=5 \
  routing.preferences.quality=5 \
  routing.preferences.speed=2 \
  routing.preferences.cost=1 \
  routing.maxPrice=0.4 \
  routing.requirements="with audio, 1080p or better"
```

**JSON**:

```json
{
  "taskType": "videoInference",
  "taskUUID": "50836053-a0ee-4cf5-b9d6-ae7c5d140ada",
  "model": "auto",
  "positivePrompt": "a drone shot over a harbor at sunrise",
  "duration": 5,
  "routing": {
    "preferences": {
      "quality": 5,
      "speed": 2,
      "cost": 1
    },
    "maxPrice": 0.4,
    "requirements": "with audio, 1080p or better"
  }
}
```

---

### [allowedModels](https://runware.ai/docs/models-api/model-router#request-allowedmodels)

- **Type**: `array of strings`
- **Min items**: `2`

Models the router may choose from. Nothing outside this list is considered, so a request none of them can serve is refused.

### [excludedModels](https://runware.ai/docs/models-api/model-router#request-excludedmodels)

- **Type**: `array of strings`
- **Min items**: `1`

Models the router may not choose. Every other model stays a candidate.

### [preferences](https://runware.ai/docs/models-api/model-router#request-preferences)

- **Path**: `preferences.quality`
- **Type**: `object (3 properties)`

Relative importance of each dimension when models are compared. Weights, not thresholds. A dimension you leave out is weighed at its default, quality 5, speed 3 and cost 2.

#### [quality](https://runware.ai/docs/models-api/model-router#request-preferences-quality)

- **Path**: `preferences.quality`
- **Type**: `integer`
- **Min**: `0`
- **Max**: `5`

Importance of one dimension. `0` leaves it out of the decision.

#### [speed](https://runware.ai/docs/models-api/model-router#request-preferences-speed)

- **Path**: `preferences.speed`
- **Type**: `integer`
- **Min**: `0`
- **Max**: `5`

Importance of one dimension. `0` leaves it out of the decision.

#### [cost](https://runware.ai/docs/models-api/model-router#request-preferences-cost)

- **Path**: `preferences.cost`
- **Type**: `integer`
- **Min**: `0`
- **Max**: `5`

Importance of one dimension. `0` leaves it out of the decision.

### [maxPrice](https://runware.ai/docs/models-api/model-router#request-maxprice)

- **Type**: `float`
- **Min**: `0`

Upper bound on what this request may cost, in USD. A model whose cost cannot be bounded is not chosen.

### [requirements](https://runware.ai/docs/models-api/model-router#request-requirements)

- **Type**: `string`
- **Max**: `3000`

Conditions the result has to meet, in plain words, such as a style or a feature. A model that cannot meet them is not chosen. Output size is set with width and height rather than described here.

Leaving `preferences` out weighs **quality 5, speed 3 and cost 2**. A dimension missing from an object you do send is filled the same way, so `{"quality": 5, "cost": 2}` still weighs speed at 3. Send `0` for a dimension to leave it out of the decision.

A preference **orders the models that fit**, a requirement **decides which ones fit at all**.

`requirements` describes **the result**, the prompt describes **the subject**, so "with audio, 1080p or better" belongs in one and the scene in the other. When a request has no prompt, the prompt is written from the requirements too.

Write a requirement as **something a model has to be able to do**. The router keeps every model that can do it, so "with a transparent background" cuts the field to the models that produce one. A bar like "refined composition and harmonious colors" sets **a level for the result**, and any model can be asked for that, so the field stays as it was and the weights decide on their own. Set `preferences.quality` for that kind of bar.

### Reading a price ceiling

`maxPrice` is checked against **what the request you sent would cost**. A model billed by the second is costed over the duration you asked for, and one billed per image over the number of results, so the same number means the same thing for every model.

Models often publish several rates for one unit, one per quality tier or resolution. The ceiling is checked against **the highest of them**, because the tier a request lands on is settled when it runs. A model that would have come in under your ceiling on a cheaper tier is turned away. Raise the number and it comes back.

Some models cannot be priced before the run. While `maxPrice` is set those are **never chosen**, because there is no figure to check. Send the request without `maxPrice` to reach them, and weigh `cost` in `preferences` instead.

### Allowed and excluded models

`allowedModels` and `excludedModels` narrow **which models can be chosen at all**, before any weighing happens. Use them when the set you ship from is already fixed, by an approval process or by your own testing.

**TypeScript**:

```typescript
import { createClient } from '@runware/sdk'

const client = await createClient({ apiKey: process.env.RUNWARE_API_KEY })

const [result] = await client.run<'image'>({
  taskType: 'imageInference',
  model: 'auto',
  positivePrompt: 'a ceramic mug on a linen tablecloth',
  routing: {
    allowedModels: [
      'bfl:2@1',
      'bfl:4@1'
    ],
    preferences: {
      quality: 5,
      cost: 2
    }
  }
})
```

**Python**:

```python
import asyncio
import os

from runware import Runware

async def main():
    async with Runware(api_key=os.environ["RUNWARE_API_KEY"]) as client:
        results = await client.run({
            "taskType": "imageInference",
            "model": "auto",
            "positivePrompt": "a ceramic mug on a linen tablecloth",
            "routing": {
                "allowedModels": [
                    "bfl:2@1",
                    "bfl:4@1"
                ],
                "preferences": {
                    "quality": 5,
                    "cost": 2
                }
            }
        })

asyncio.run(main())
```

**cURL**:

```bash
curl https://api.runware.ai/v1 \
  -H "Authorization: Bearer $RUNWARE_API_KEY" \
  -H "Content-Type: application/json" \
  -d '[
    {
      "taskType": "imageInference",
      "taskUUID": "198c7f86-8b4f-4ba7-a6b7-5a24f9d8e8f5",
      "model": "auto",
      "positivePrompt": "a ceramic mug on a linen tablecloth",
      "routing": {
        "allowedModels": [
          "bfl:2@1",
          "bfl:4@1"
        ],
        "preferences": {
          "quality": 5,
          "cost": 2
        }
      }
    }
  ]'
```

**CLI**:

```bash
runware run auto \
  --task-type imageInference \
  positivePrompt="a ceramic mug on a linen tablecloth" \
  routing.allowedModels.0=bfl:2@1 \
  routing.allowedModels.1=bfl:4@1 \
  routing.preferences.quality=5 \
  routing.preferences.cost=2
```

**JSON**:

```json
{
  "taskType": "imageInference",
  "taskUUID": "198c7f86-8b4f-4ba7-a6b7-5a24f9d8e8f5",
  "model": "auto",
  "positivePrompt": "a ceramic mug on a linen tablecloth",
  "routing": {
    "allowedModels": [
      "bfl:2@1",
      "bfl:4@1"
    ],
    "preferences": {
      "quality": 5,
      "cost": 2
    }
  }
}
```

The two are **mutually exclusive**, and a request that sends both is rejected.

`allowedModels` takes **at least two names**. With a single allowed model there is nothing to choose between, so send that model as `model` instead.

Each entry is an **AIR identifier or a model slug**, and every name has to be one the catalog publishes. A name that is not is **rejected, with the name quoted in the message**.

Names are matched **case-insensitively**, so `bfl:2@1` and `BFL:2@1` are the same model and a list holding both is rejected as a repeat.

## When nothing is chosen

When the router cannot choose, it **returns an error rather than guessing**. Every error says what stopped it, so you can correct the request without reading the catalog.

- `modelRouterUnsupportedTaskType`: Routing is not available for that task type. The message gives the current task type when the one you sent has been superseded.
- `noEligibleModel`: No model can serve the request as sent. The `reason` says what ruled the rest out, such as a parameter no model of that kind accepts, a value outside every model's range, or a price ceiling nothing meets.
- `modelRouterNeedsDescription`: The request includes media but nothing that says what to make, and the chosen model cannot run without it. Describe the result in `routing.requirements`, or send the parameter the message names.
- `invalidParameter`: A parameter no model declares, or an unknown key inside `routing`. The message gives the parameter, and a near miss such as `inputs.strength` for `strength` is named with it.
- `modelRouterInvalidModelList`: `routing.allowedModels` or `routing.excludedModels` is not an array of distinct model identifiers. An empty array is rejected, and so is the same model named twice in any spelling.
- `modelRouterTooFewAllowedModels`: `routing.allowedModels` holds fewer than two names. Add another, or send the model you want as `model`.
- `modelRouterConflictingModelLists`: Both `routing.allowedModels` and `routing.excludedModels` were sent. Keep the one that states the set you want.
- `modelRouterUnknownModel`: A name in `routing.allowedModels` or `routing.excludedModels` is not a model the catalog publishes. The message quotes the name and says which list it came from.
- `modelRouterUnavailable` (retryable): Routing is temporarily unavailable. Retry, or send the request with a specific model.

> [!NOTE]
> The router only chooses from the official models, the ones in the [model catalog](https://runware.ai/docs/models). Community models and your organization's private models are never chosen, and stay available by naming their AIR identifier.

---

## Model Upload

- **URL:** https://runware.ai/docs/models-api/model-upload
- **Description:** Upload and manage your custom AI models on the Runware platform. Integrate your own checkpoints, LoRAs, and other model types into your workflow.

## Introduction

The Model Upload API lets you integrate **custom models** into the Runware platform. Upload your own checkpoints, LoRAs, or other supported model types and use them in generation tasks just like any other model on the platform.

Uploaded models are automatically **optimized for the Sonic Inference Engine®**, enhancing speed and efficiency without compromising output quality. Once processed, models are distributed across our infrastructure and can be referenced by their assigned identifiers in any API request.

### Supported model categories

- **Checkpoints**: Base models across multiple architectures including Stable Diffusion (1.x, 2.x, XL, 3.x) and FLUX.
- **LoRAs**: Low-Rank Adaptation models for style and concept fine-tuning.
- **LyCORIS**: An advanced alternative to LoRA for model fine-tuning.
- **VAE**: Variational Autoencoder models for image encoding and decoding.
- **Embeddings**: Textual Inversion embeddings for custom concepts and styles.

### Visibility and versioning

**You control who can reach each model**: public makes it available to all platform users, private restricts it to your organization. The API also keeps multiple versions of the same model, so you can iterate on weights or configuration without losing the history.

### Storage pricing

Model upload is currently in **beta and free of charge**. There are no costs for uploading or storing models during this period.

After the beta period, storage will be charged at **$0.05 per GB per month**, rounded up to the nearest GB and calculated daily. We will not retroactively charge for storage used during the beta. A positive account balance is required to upload new models.

## Request

The Runware API always accepts an array of objects as input, where each object represents a **specific task to be performed**. The structure of the object varies depending on the type of the task. For this section, we will focus on the parameters related to the **model upload task**.

The following JSON snippet shows the basic structure of a request object.

**TypeScript**:

```typescript
import { createClient } from '@runware/sdk'

const client = await createClient({ apiKey: process.env.RUNWARE_API_KEY })

const result = await client.modelUpload({
  category: 'checkpoint',
  architecture: 'flux-1-dev',
  format: 'safetensors',
  air: 'myorg:42@1',
  uniqueIdentifier: 'abc123def456',
  name: 'My Custom Model',
  version: 'v1',
  downloadURL: 'https://example.com/models/my-model.safetensors',
  private: true
})
```

**Python**:

```python
import asyncio
import os

from runware import Runware

async def main():
    async with Runware(api_key=os.environ["RUNWARE_API_KEY"]) as client:
        result = await client.model_upload({
            "category": "checkpoint",
            "architecture": "flux-1-dev",
            "format": "safetensors",
            "air": "myorg:42@1",
            "uniqueIdentifier": "abc123def456",
            "name": "My Custom Model",
            "version": "v1",
            "downloadURL": "https://example.com/models/my-model.safetensors",
            "private": True
        })

asyncio.run(main())
```

**cURL**:

```bash
curl https://api.runware.ai/v1 \
  -H "Authorization: Bearer $RUNWARE_API_KEY" \
  -H "Content-Type: application/json" \
  -d '[
    {
      "taskType": "modelUpload",
      "taskUUID": "b92ea202-349f-4560-adae-abb55a8146ee",
      "category": "checkpoint",
      "architecture": "flux-1-dev",
      "format": "safetensors",
      "air": "myorg:42@1",
      "uniqueIdentifier": "abc123def456",
      "name": "My Custom Model",
      "version": "v1",
      "downloadURL": "https://example.com/models/my-model.safetensors",
      "private": true
    }
  ]'
```

**CLI**:

```bash
runware model upload \
  --category checkpoint \
  --architecture flux-1-dev \
  --format safetensors \
  --air myorg:42@1 \
  --unique-identifier abc123def456 \
  --name "My Custom Model" \
  --version v1 \
  --download-url https://example.com/models/my-model.safetensors \
  --private true
```

**JSON**:

```json
{
  "taskType": "modelUpload",
  "taskUUID": "b92ea202-349f-4560-adae-abb55a8146ee",
  "category": "checkpoint",
  "architecture": "flux-1-dev",
  "format": "safetensors",
  "air": "myorg:42@1",
  "uniqueIdentifier": "abc123def456",
  "name": "My Custom Model",
  "version": "v1",
  "downloadURL": "https://example.com/models/my-model.safetensors",
  "private": true
}
```

---

### [taskType](https://runware.ai/docs/models-api/model-upload#request-tasktype)

- **Type**: `string`
- **Required**: true
- **Value**: `modelUpload`

Identifier for the type of task being performed.

### [taskUUID](https://runware.ai/docs/models-api/model-upload#request-taskuuid)

- **Type**: `string`
- **Required**: true
- **Format**: `UUID v4`

UUID v4 identifier for tracking tasks and matching async responses. Must be unique per task.

### [category](https://runware.ai/docs/models-api/model-upload#request-category)

- **Type**: `string`
- **Required**: true

Category of the model.

**Allowed values**: `checkpoint` `lora` `lycoris` `vae` `embeddings`

### [format](https://runware.ai/docs/models-api/model-upload#request-format)

- **Type**: `string`
- **Required**: true

Format of the model file.

**Allowed values**: `safetensors`

### [air](https://runware.ai/docs/models-api/model-upload#request-air)

- **Type**: `string`

Artificial Intelligence Resource identifier. Format: `provider:model@version`.

### [uniqueIdentifier](https://runware.ai/docs/models-api/model-upload#request-uniqueidentifier)

- **Type**: `string`

Unique identifier for the model.

### [name](https://runware.ai/docs/models-api/model-upload#request-name)

- **Type**: `string`
- **Required**: true

Name of the model.

### [version](https://runware.ai/docs/models-api/model-upload#request-version)

- **Type**: `string`
- **Required**: true

Version of the model.

### [downloadURL](https://runware.ai/docs/models-api/model-upload#request-downloadurl)

- **Type**: `string`
- **Required**: true
- **Format**: `uri`

URL where the model file is hosted.

### [private](https://runware.ai/docs/models-api/model-upload#request-private)

- **Type**: `boolean`
- **Default**: `true`

Whether the model should be private.

### [heroImageURL](https://runware.ai/docs/models-api/model-upload#request-heroimageurl)

- **Type**: `string`
- **Format**: `uri`

URL of the hero image.

### [tags](https://runware.ai/docs/models-api/model-upload#request-tags)

- **Type**: `array of strings`

Tags associated with the model.

### [shortDescription](https://runware.ai/docs/models-api/model-upload#request-shortdescription)

- **Type**: `string`

Short description of the model.

### [comment](https://runware.ai/docs/models-api/model-upload#request-comment)

- **Type**: `string`

Additional comments or notes.

### Checkpoints

When `category` is set to `checkpoint`, the following additional parameters are available:

### [type](https://runware.ai/docs/models-api/model-upload#request-type)

- **Type**: `string`

Type of the model (specific to category).

**Allowed values**: `base` `inpainting`

### [architecture](https://runware.ai/docs/models-api/model-upload#request-architecture)

- **Type**: `string`
- **Required**: true

Architecture of the model.

**Allowed values**: `exactly-illustrative` `flux-1-dev` `flux-1-kontext-dev` `flux-1-schnell` `illustrious` `noobai` `pony` `sd-1-5` `sdxl` `sdxl-lightning` `sdxl-turbo` `z-image` `z-image-turbo`

### [defaultScheduler](https://runware.ai/docs/models-api/model-upload#request-defaultscheduler)

- **Type**: `string`

Default scheduler.

### [defaultSteps](https://runware.ai/docs/models-api/model-upload#request-defaultsteps)

- **Type**: `integer`
- **Min**: `1`

Default number of inference steps.

### [defaultCFG](https://runware.ai/docs/models-api/model-upload#request-defaultcfg)

- **Type**: `float`
- **Min**: `0`

Default classifier-free guidance scale.

### [defaultStrength](https://runware.ai/docs/models-api/model-upload#request-defaultstrength)

- **Type**: `float`
- **Min**: `0`
- **Max**: `1`

Default strength for img2img.

### LoRAs

When `category` is set to `lora`, the following additional parameters are available:

### [type](https://runware.ai/docs/models-api/model-upload#request-type)

- **Type**: `string`

Type of the model (specific to category).

**Allowed values**: `positive` `negative`

### [architecture](https://runware.ai/docs/models-api/model-upload#request-architecture)

- **Type**: `string`
- **Required**: true

Architecture of the model.

**Allowed values**: `flux-1-dev` `flux-1-kontext-dev` `flux-1-schnell` `flux-2-dev` `flux-2-klein-4b` `flux-2-klein-9b` `flux-2-klein-base-4b` `flux-2-klein-base-9b` `hidream-dev` `hidream-fast` `hidream-full` `illustrious` `krea-2-raw-oss` `krea-2-turbo-oss` `ltx-2-3` `noobai` `pony` `qwen-image` `qwen-image-edit` `qwen-image-edit-plus` `qwen-image-layered` `sd-1-5` `sd3` `sdxl` `sdxl-lightning` `sdxl-turbo` `z-image` `z-image-turbo`

### [defaultWeight](https://runware.ai/docs/models-api/model-upload#request-defaultweight)

- **Type**: `float`

Default weight for the model.

### [positiveTriggerWords](https://runware.ai/docs/models-api/model-upload#request-positivetriggerwords)

- **Type**: `string`

List of positive trigger words.

### LyCORIS

When `category` is set to `lycoris`, the following additional parameters are available:

### [type](https://runware.ai/docs/models-api/model-upload#request-type)

- **Type**: `string`

Type of the model (specific to category).

**Allowed values**: `positive` `negative`

### [architecture](https://runware.ai/docs/models-api/model-upload#request-architecture)

- **Type**: `string`
- **Required**: true

Architecture of the model.

**Allowed values**: `flux-1-dev` `flux-1-kontext-dev` `flux-1-schnell` `flux-2-dev` `flux-2-klein-4b` `flux-2-klein-9b` `flux-2-klein-base-4b` `flux-2-klein-base-9b` `hidream-dev` `hidream-fast` `hidream-full` `illustrious` `noobai` `pony` `qwen-image` `qwen-image-edit` `qwen-image-edit-plus` `qwen-image-layered` `sd-1-5` `sd3` `sdxl` `sdxl-lightning` `sdxl-turbo` `z-image` `z-image-turbo`

### [defaultWeight](https://runware.ai/docs/models-api/model-upload#request-defaultweight)

- **Type**: `float`

Default weight for the model.

### [positiveTriggerWords](https://runware.ai/docs/models-api/model-upload#request-positivetriggerwords)

- **Type**: `string`

List of positive trigger words.

### VAE

When `category` is set to `vae`, the following additional parameters are available:

### [architecture](https://runware.ai/docs/models-api/model-upload#request-architecture)

- **Type**: `string`
- **Required**: true

Architecture of the model.

**Allowed values**: `illustrious` `noobai` `pony` `sd-1-5` `sdxl` `sdxl-lightning` `sdxl-turbo`

### Embeddings

When `category` is set to `embeddings`, the following additional parameters are available:

### [type](https://runware.ai/docs/models-api/model-upload#request-type)

- **Type**: `string`

Type of the model (specific to category).

**Allowed values**: `positive` `negative`

### [architecture](https://runware.ai/docs/models-api/model-upload#request-architecture)

- **Type**: `string`
- **Required**: true

Architecture of the model.

**Allowed values**: `illustrious` `noobai` `pony` `sd-1-5` `sdxl` `sdxl-lightning` `sdxl-turbo`

## Response

The API **streams a sequence of status messages** as your model progresses through the upload pipeline. Each message uses the same structure but indicates the current processing phase:

1. **Validated**: Model parameters and configuration have been verified.
2. **Downloaded**: Model file has been retrieved from the provided URL.
3. **Optimized**: Model has been optimized for the Sonic Inference Engine.
4. **Stored**: Model has been uploaded to distributed storage.
5. **Ready**: Model is deployed and available for use in generation tasks.

```json
{
  "data": [
    {
      "taskType": "modelUpload",
      "taskUUID": "b92ea202-349f-4560-adae-abb55a8146ee",
      "status": "ready",
      "message": "Model successfully deployed and ready for use.",
      "air": "myorg:42@1"
    }
  ]
}
```

---

### [taskType](https://runware.ai/docs/models-api/model-upload#response-tasktype)

- **Type**: `string`
- **Value**: `modelUpload`

Identifier for the type of task this response belongs to.

### [taskUUID](https://runware.ai/docs/models-api/model-upload#response-taskuuid)

- **Type**: `string`
- **Required**: true
- **Format**: `UUID v4`

UUID v4 identifier echoed from the original request, used to match async responses to their tasks.

### [status](https://runware.ai/docs/models-api/model-upload#response-status)

- **Type**: `string`
- **Required**: true

Status of the upload operation phase.

**Possible values**: `validated` `downloaded` `optimized` `stored` `ready` `failed`

### [message](https://runware.ai/docs/models-api/model-upload#response-message)

- **Type**: `string`
- **Required**: true

Status message or error details.

### [air](https://runware.ai/docs/models-api/model-upload#response-air)

- **Type**: `string`

The AIR identifier of the uploaded model.

---

## Account Management

- **URL:** https://runware.ai/docs/models-api/account-management
- **Description:** Retrieve account details, team members, API keys, and usage stats (spend, performance, errors) for your organization with the account management API.

## Introduction

The `accountManagement` task **reads your organization's account data over the API**: the `team` and their roles, your API keys, the current `balance`, and usage statistics. Use it whenever a script needs account state that would otherwise mean opening the web console, like billing automation or a usage alert.

Everything runs through the `operation` parameter: it selects the dataset and **shapes both the request and the response**. Each operation is documented in its own section below.

| Operation | Returns |
| --- | --- |
| `getDetails` | Organization info, team, API keys, and rolling usage totals. |
| `getUsageActivity` | Requests and spend over a date range, broken down by day, model, and/or API key. |
| `getUsagePerformance` | Per-model inference-time percentiles over a date range. |
| `getUsageErrors` | Client (`4xx`) and server (`5xx`) error counts over a date range. |

The three usage operations share the same request parameters (a date window plus optional filters) and the same `usage` response envelope, **differing only in the metrics each row reports**.

## getDetails

Everything about the account in one call, with **no date range or filters**. The response includes the organization identity, the current `balance`, the full `team` roster with roles, and every API key with its lifetime request count.

In the dashboard, **your organization is called a workspace**. `organizationName` is the workspace name, and `AIRSource` is the value shown as Workspace ID.

The `usage` object here holds **rolling totals** rather than a time breakdown: credits and requests for `today`, `last7Days`, `last30Days`, and lifetime `total`. Use `getDetails` for a point-in-time picture of the account, and the operations below when you need consumption sliced across a date range.

### Request

**TypeScript**:

```typescript
import { createClient } from '@runware/sdk'

const client = await createClient({ apiKey: process.env.RUNWARE_API_KEY })

const result = await client.accountManagement({
  operation: 'getDetails'
})
```

**Python**:

```python
import asyncio
import os

from runware import Runware

async def main():
    async with Runware(api_key=os.environ["RUNWARE_API_KEY"]) as client:
        result = await client.account_management({
            "operation": "getDetails"
        })

asyncio.run(main())
```

**cURL**:

```bash
curl https://api.runware.ai/v1 \
  -H "Authorization: Bearer $RUNWARE_API_KEY" \
  -H "Content-Type: application/json" \
  -d '[
    {
      "taskType": "accountManagement",
      "taskUUID": "f4dd3dfe-955f-49d5-a785-7e3b633d6e7a",
      "operation": "getDetails"
    }
  ]'
```

**CLI**:

```bash
runware account details
```

**JSON**:

```json
{
  "taskType": "accountManagement",
  "taskUUID": "f4dd3dfe-955f-49d5-a785-7e3b633d6e7a",
  "operation": "getDetails"
}
```

---

### [taskType](https://runware.ai/docs/models-api/account-management#request-tasktype)

- **Type**: `string`
- **Required**: true
- **Value**: `accountManagement`

Identifier for the type of task being performed.

### [taskUUID](https://runware.ai/docs/models-api/account-management#request-taskuuid)

- **Type**: `string`
- **Required**: true
- **Format**: `UUID v4`

UUID v4 identifier for tracking tasks and matching async responses. Must be unique per task.

### [operation](https://runware.ai/docs/models-api/account-management#request-operation)

- **Type**: `string`
- **Required**: true
- **Value**: `getDetails`

The specific account management operation to perform.

### Response

```json
{
  "data": [
    {
      "taskType": "accountManagement",
      "taskUUID": "f4dd3dfe-955f-49d5-a785-7e3b633d6e7a",
      "operation": "getDetails",
      "organizationUUID": "a6379343-9ff2-46a0-996b-e4a7b3057c88",
      "organizationName": "Acme Corporation",
      "AIRSource": "acme",
      "balance": 2450.75,
      "team": [
        { "name": "John Smith", "email": "john.smith@acme.com", "roles": ["Owner"], "joinedAt": "2024-01-15T10:30:00Z" }
      ],
      "apiKeys": [
        { "name": "Production API Key", "apiKey": "YHluz4gk5KU4ZZWr****************", "enabled": true, "createdAt": "2024-01-20T11:00:00Z", "requests": 15420, "lastUsedAt": "2025-10-12T08:45:30Z" }
      ],
      "usage": {
        "today": { "credits": 35.80, "requests": 1850 },
        "last7Days": { "credits": 412.25, "requests": 21400 },
        "last30Days": { "credits": 1685.90, "requests": 87560 },
        "total": { "credits": 48920.50, "requests": 2540318 }
      }
    }
  ]
}
```

---

### [taskType](https://runware.ai/docs/models-api/account-management#response-tasktype)

- **Type**: `string`
- **Required**: true
- **Value**: `accountManagement`

Identifier for the type of task this response belongs to.

### [taskUUID](https://runware.ai/docs/models-api/account-management#response-taskuuid)

- **Type**: `string`
- **Required**: true
- **Format**: `UUID v4`

UUID v4 identifier echoed from the original request, used to match async responses to their tasks.

### [operation](https://runware.ai/docs/models-api/account-management#response-operation)

- **Type**: `string`
- **Required**: true
- **Value**: `getDetails`

The account management operation that produced this response.

### [organizationName](https://runware.ai/docs/models-api/account-management#response-organizationname)

- **Type**: `string`
- **Required**: true

The name of the organization.

### [organizationUUID](https://runware.ai/docs/models-api/account-management#response-organizationuuid)

- **Type**: `string`
- **Required**: true
- **Format**: `UUID v4`

Unique identifier for the organization.

### [AIRSource](https://runware.ai/docs/models-api/account-management#response-airsource)

- **Type**: `string`

AIR source set for the organization in the dashboard. Models uploaded through the API must use it as the source of their `air`.

### [balance](https://runware.ai/docs/models-api/account-management#response-balance)

- **Type**: `float`
- **Required**: true

Current account balance.

### [team](https://runware.ai/docs/models-api/account-management#response-team)

- **Path**: `team.name`
- **Type**: `array of objects (4 properties)`
- **Required**: true

List of team members.

#### [name](https://runware.ai/docs/models-api/account-management#response-team-name)

- **Path**: `team.name`
- **Type**: `string`
- **Required**: true

Full name of the team member.

#### [email](https://runware.ai/docs/models-api/account-management#response-team-email)

- **Path**: `team.email`
- **Type**: `string`
- **Required**: true
- **Format**: `email`

Email address of the team member.

#### [roles](https://runware.ai/docs/models-api/account-management#response-team-roles)

- **Path**: `team.roles`
- **Type**: `array of strings`
- **Required**: true

The member's role in the organization: `Owner`, `Admin` or `Developer`. What each role can do is in [Team and roles](https://runware.ai/docs/models-api/accounts.md#team-and-roles).

#### [joinedAt](https://runware.ai/docs/models-api/account-management#response-team-joinedat)

- **Path**: `team.joinedAt`
- **Type**: `string | null`
- **Format**: `date-time`

Date and time when the member joined.

### [apiKeys](https://runware.ai/docs/models-api/account-management#response-apikeys)

- **Path**: `apiKeys.apiKey`
- **Type**: `array of objects (7 properties)`
- **Required**: true

List of API keys associated with the account.

#### [apiKey](https://runware.ai/docs/models-api/account-management#response-apikeys-apikey)

- **Path**: `apiKeys.apiKey`
- **Type**: `string`
- **Required**: true

The API key string (partially masked).

#### [name](https://runware.ai/docs/models-api/account-management#response-apikeys-name)

- **Path**: `apiKeys.name`
- **Type**: `string`
- **Required**: true

Name or label for the API key.

#### [description](https://runware.ai/docs/models-api/account-management#response-apikeys-description)

- **Path**: `apiKeys.description`
- **Type**: `string | null`

Description of the API key, or null when it has none.

#### [enabled](https://runware.ai/docs/models-api/account-management#response-apikeys-enabled)

- **Path**: `apiKeys.enabled`
- **Type**: `boolean`
- **Required**: true

Whether the API key is active.

#### [createdAt](https://runware.ai/docs/models-api/account-management#response-apikeys-createdat)

- **Path**: `apiKeys.createdAt`
- **Type**: `string`
- **Required**: true
- **Format**: `date-time`

Date and time when the key was created.

#### [lastUsedAt](https://runware.ai/docs/models-api/account-management#response-apikeys-lastusedat)

- **Path**: `apiKeys.lastUsedAt`
- **Type**: `string | null`
- **Format**: `date-time`

Date and time when the key was last used, or null when it has never been used.

#### [requests](https://runware.ai/docs/models-api/account-management#response-apikeys-requests)

- **Path**: `apiKeys.requests`
- **Type**: `integer`

Total number of requests made with this key.

### [usage](https://runware.ai/docs/models-api/account-management#response-usage)

- **Path**: `usage.today`
- **Type**: `object (12 properties)`
- **Required**: true

Account usage statistics.

#### [today](https://runware.ai/docs/models-api/account-management#response-usage-today)

- **Path**: `usage.today`
- **Type**: `object (2 properties)`
- **Required**: true

Usage stats for today.

##### [credits](https://runware.ai/docs/models-api/account-management#response-usage-today-credits)

- **Path**: `usage.today.credits`
- **Type**: `float`
- **Required**: true

Total credits consumed.

##### [requests](https://runware.ai/docs/models-api/account-management#response-usage-today-requests)

- **Path**: `usage.today.requests`
- **Type**: `integer`
- **Required**: true

Total API requests made.

#### [last7Days](https://runware.ai/docs/models-api/account-management#response-usage-last7days)

- **Path**: `usage.last7Days`
- **Type**: `object (2 properties)`
- **Required**: true

Usage stats for the last 7 days.

##### [credits](https://runware.ai/docs/models-api/account-management#response-usage-last7days-credits)

- **Path**: `usage.last7Days.credits`
- **Type**: `float`
- **Required**: true

Total credits consumed.

##### [requests](https://runware.ai/docs/models-api/account-management#response-usage-last7days-requests)

- **Path**: `usage.last7Days.requests`
- **Type**: `integer`
- **Required**: true

Total API requests made.

#### [last30Days](https://runware.ai/docs/models-api/account-management#response-usage-last30days)

- **Path**: `usage.last30Days`
- **Type**: `object (2 properties)`
- **Required**: true

Usage stats for the last 30 days.

##### [credits](https://runware.ai/docs/models-api/account-management#response-usage-last30days-credits)

- **Path**: `usage.last30Days.credits`
- **Type**: `float`
- **Required**: true

Total credits consumed.

##### [requests](https://runware.ai/docs/models-api/account-management#response-usage-last30days-requests)

- **Path**: `usage.last30Days.requests`
- **Type**: `integer`
- **Required**: true

Total API requests made.

#### [total](https://runware.ai/docs/models-api/account-management#response-usage-total)

- **Path**: `usage.total`
- **Type**: `object (2 properties)`
- **Required**: true

Total lifetime usage stats.

##### [credits](https://runware.ai/docs/models-api/account-management#response-usage-total-credits)

- **Path**: `usage.total.credits`
- **Type**: `float`
- **Required**: true

Total credits consumed.

##### [requests](https://runware.ai/docs/models-api/account-management#response-usage-total-requests)

- **Path**: `usage.total.requests`
- **Type**: `integer`
- **Required**: true

Total API requests made.

## getUsageActivity

How much the account spent and how many requests it ran, over the window you set with `startDate` and `endDate`. This is the call behind a **usage dashboard** or a **monthly billing report**.

`groupBy` controls how the totals are sliced. Ask for `date` and you get a `timeseries` of per-day rows. Ask for `model` or `apiKey` and the same totals come back **split by that dimension**, and you can request several at once. Each slice arrives under `usage` as its own breakdown: a `data` array with one row per bucket (`count` and `spend`), plus a `meta` roll-up that totals the window and projects a 30-day spend.

### Request

**TypeScript**:

```typescript
import { createClient } from '@runware/sdk'

const client = await createClient({ apiKey: process.env.RUNWARE_API_KEY })

const result = await client.accountManagement({
  operation: 'getUsageActivity',
  startDate: '2026-07-01',
  endDate: '2026-07-06',
  groupBy: [
    'date',
    'model'
  ],
  timezone: 'America/New_York'
})
```

**Python**:

```python
import asyncio
import os

from runware import Runware

async def main():
    async with Runware(api_key=os.environ["RUNWARE_API_KEY"]) as client:
        result = await client.account_management({
            "operation": "getUsageActivity",
            "startDate": "2026-07-01",
            "endDate": "2026-07-06",
            "groupBy": [
                "date",
                "model"
            ],
            "timezone": "America/New_York"
        })

asyncio.run(main())
```

**cURL**:

```bash
curl https://api.runware.ai/v1 \
  -H "Authorization: Bearer $RUNWARE_API_KEY" \
  -H "Content-Type: application/json" \
  -d '[
    {
      "taskType": "accountManagement",
      "taskUUID": "b7e0a3f2-3c1a-4d9e-8f2b-1a2c3d4e5f60",
      "operation": "getUsageActivity",
      "startDate": "2026-07-01",
      "endDate": "2026-07-06",
      "groupBy": [
        "date",
        "model"
      ],
      "timezone": "America/New_York"
    }
  ]'
```

**CLI**:

```bash
runware account getUsageActivity
```

**JSON**:

```json
{
  "taskType": "accountManagement",
  "taskUUID": "b7e0a3f2-3c1a-4d9e-8f2b-1a2c3d4e5f60",
  "operation": "getUsageActivity",
  "startDate": "2026-07-01",
  "endDate": "2026-07-06",
  "groupBy": [
    "date",
    "model"
  ],
  "timezone": "America/New_York"
}
```

---

### [taskType](https://runware.ai/docs/models-api/account-management#request-tasktype)

- **Type**: `string`
- **Required**: true
- **Value**: `accountManagement`

Identifier for the type of task being performed.

### [taskUUID](https://runware.ai/docs/models-api/account-management#request-taskuuid)

- **Type**: `string`
- **Required**: true
- **Format**: `UUID v4`

UUID v4 identifier for tracking tasks and matching async responses. Must be unique per task.

### [operation](https://runware.ai/docs/models-api/account-management#request-operation)

- **Type**: `string`
- **Required**: true
- **Value**: `getUsageActivity`

The specific account management operation to perform.

### [startDate](https://runware.ai/docs/models-api/account-management#request-startdate)

- **Type**: `string`
- **Format**: `date`

Start of the usage window (inclusive).

### [endDate](https://runware.ai/docs/models-api/account-management#request-enddate)

- **Type**: `string`
- **Format**: `date`

End of the usage window (inclusive). Must be on or after startDate, and the span must not exceed 30 days.

### [models](https://runware.ai/docs/models-api/account-management#request-models)

- **Type**: `array of strings`
- **Max items**: `100`

Restrict usage to these model AIRs. Defaults to all models.

### [apiKeys](https://runware.ai/docs/models-api/account-management#request-apikeys)

- **Type**: `array of strings`
- **Max items**: `100`

Restrict usage to these API key UUIDs. Defaults to all keys.

### [groupBy](https://runware.ai/docs/models-api/account-management#request-groupby)

- **Type**: `array of strings`
- **Default**: `date,model`

Breakdowns to return.

### [timezone](https://runware.ai/docs/models-api/account-management#request-timezone)

- **Type**: `string`
- **Default**: `UTC`

IANA timezone name used for day-bucketing.

### Response

```json
{
  "data": [
    {
      "taskType": "accountManagement",
      "taskUUID": "b7e0a3f2-3c1a-4d9e-8f2b-1a2c3d4e5f60",
      "operation": "getUsageActivity",
      "startDate": "2026-07-01",
      "endDate": "2026-07-06",
      "usage": {
        "timeseries": {
          "data": [{ "date": "2026-07-01", "count": 340, "spend": 120.05154 }],
          "meta": { "totalRequests": 1197, "totalResults": 1197, "totalSpend": 493.7819, "avgDailySpend": 87.37, "projectedSpend": 2708.55 }
        },
        "model": {
          "data": [{ "date": "2026-07-01", "model": "google:gemini@omni-flash-1.1", "modelName": "Gemini Omni Flash 1.1", "count": 207, "spend": 101.457393 }],
          "meta": { "totalRequests": 1197, "totalResults": 1197, "totalSpend": 493.7819, "avgDailySpend": 87.37, "projectedSpend": 2708.55 }
        }
      }
    }
  ]
}
```

---

### [taskType](https://runware.ai/docs/models-api/account-management#response-tasktype)

- **Type**: `string`
- **Required**: true
- **Value**: `accountManagement`

Identifier for the type of task this response belongs to.

### [taskUUID](https://runware.ai/docs/models-api/account-management#response-taskuuid)

- **Type**: `string`
- **Required**: true
- **Format**: `UUID v4`

UUID v4 identifier echoed from the original request, used to match async responses to their tasks.

### [operation](https://runware.ai/docs/models-api/account-management#response-operation)

- **Type**: `string`
- **Required**: true
- **Value**: `getUsageActivity`

The account management operation that produced this response.

### [startDate](https://runware.ai/docs/models-api/account-management#response-startdate)

- **Type**: `string`
- **Required**: true
- **Format**: `date`

Start of the returned window (inclusive).

### [endDate](https://runware.ai/docs/models-api/account-management#response-enddate)

- **Type**: `string`
- **Required**: true
- **Format**: `date`

End of the returned window (inclusive).

### [usage](https://runware.ai/docs/models-api/account-management#response-usage)

- **Path**: `usage.timeseries`
- **Type**: `object (36 properties)`
- **Required**: true

Account usage statistics.

#### [timeseries](https://runware.ai/docs/models-api/account-management#response-usage-timeseries)

- **Path**: `usage.timeseries`
- **Type**: `object (10 properties)`

Per-day breakdown (from groupBy date).

##### [data](https://runware.ai/docs/models-api/account-management#response-usage-timeseries-data)

- **Path**: `usage.timeseries.data`
- **Type**: `array of objects (3 properties)`
- **Required**: true

Rows for this breakdown.

##### [date](https://runware.ai/docs/models-api/account-management#response-usage-timeseries-data-date)

- **Path**: `usage.timeseries.data.date`
- **Type**: `string`
- **Required**: true
- **Format**: `date`

Day bucket.

##### [count](https://runware.ai/docs/models-api/account-management#response-usage-timeseries-data-count)

- **Path**: `usage.timeseries.data.count`
- **Type**: `integer`
- **Required**: true

Number of requests in this bucket.

##### [spend](https://runware.ai/docs/models-api/account-management#response-usage-timeseries-data-spend)

- **Path**: `usage.timeseries.data.spend`
- **Type**: `float`
- **Required**: true

Amount spent in this bucket.

##### [meta](https://runware.ai/docs/models-api/account-management#response-usage-timeseries-meta)

- **Path**: `usage.timeseries.meta`
- **Type**: `object (5 properties)`
- **Required**: true

Roll-up totals for a breakdown. Which fields are present depends on the operation.

##### [totalRequests](https://runware.ai/docs/models-api/account-management#response-usage-timeseries-meta-totalrequests)

- **Path**: `usage.timeseries.meta.totalRequests`
- **Type**: `integer`
- **Required**: true

Total requests across the window.

##### [totalResults](https://runware.ai/docs/models-api/account-management#response-usage-timeseries-meta-totalresults)

- **Path**: `usage.timeseries.meta.totalResults`
- **Type**: `integer`
- **Required**: true

Total results produced across the window.

##### [totalSpend](https://runware.ai/docs/models-api/account-management#response-usage-timeseries-meta-totalspend)

- **Path**: `usage.timeseries.meta.totalSpend`
- **Type**: `float`
- **Required**: true

Total spend across the window.

##### [avgDailySpend](https://runware.ai/docs/models-api/account-management#response-usage-timeseries-meta-avgdailyspend)

- **Path**: `usage.timeseries.meta.avgDailySpend`
- **Type**: `float`
- **Required**: true

Average spend per day. An estimate that drifts between calls.

##### [projectedSpend](https://runware.ai/docs/models-api/account-management#response-usage-timeseries-meta-projectedspend)

- **Path**: `usage.timeseries.meta.projectedSpend`
- **Type**: `float`
- **Required**: true

Projected 30-day spend extrapolated from the window. An estimate that drifts between calls.

#### [model](https://runware.ai/docs/models-api/account-management#response-usage-model)

- **Path**: `usage.model`
- **Type**: `object (12 properties)`

Per-model breakdown (from groupBy model).

##### [data](https://runware.ai/docs/models-api/account-management#response-usage-model-data)

- **Path**: `usage.model.data`
- **Type**: `array of objects (5 properties)`
- **Required**: true

Rows for this breakdown.

##### [date](https://runware.ai/docs/models-api/account-management#response-usage-model-data-date)

- **Path**: `usage.model.data.date`
- **Type**: `string`
- **Format**: `date`

Day bucket.

##### [model](https://runware.ai/docs/models-api/account-management#response-usage-model-data-model)

- **Path**: `usage.model.data.model`
- **Type**: `string`
- **Required**: true

Model AIR.

##### [modelName](https://runware.ai/docs/models-api/account-management#response-usage-model-data-modelname)

- **Path**: `usage.model.data.modelName`
- **Type**: `string`
- **Required**: true

Human-friendly model name. Falls back to the AIR when none exists.

##### [count](https://runware.ai/docs/models-api/account-management#response-usage-model-data-count)

- **Path**: `usage.model.data.count`
- **Type**: `integer`
- **Required**: true

Number of requests in this bucket.

##### [spend](https://runware.ai/docs/models-api/account-management#response-usage-model-data-spend)

- **Path**: `usage.model.data.spend`
- **Type**: `float`
- **Required**: true

Amount spent in this bucket.

##### [meta](https://runware.ai/docs/models-api/account-management#response-usage-model-meta)

- **Path**: `usage.model.meta`
- **Type**: `object (5 properties)`
- **Required**: true

Roll-up totals for a breakdown. Which fields are present depends on the operation.

##### [totalRequests](https://runware.ai/docs/models-api/account-management#response-usage-model-meta-totalrequests)

- **Path**: `usage.model.meta.totalRequests`
- **Type**: `integer`
- **Required**: true

Total requests across the window.

##### [totalResults](https://runware.ai/docs/models-api/account-management#response-usage-model-meta-totalresults)

- **Path**: `usage.model.meta.totalResults`
- **Type**: `integer`
- **Required**: true

Total results produced across the window.

##### [totalSpend](https://runware.ai/docs/models-api/account-management#response-usage-model-meta-totalspend)

- **Path**: `usage.model.meta.totalSpend`
- **Type**: `float`
- **Required**: true

Total spend across the window.

##### [avgDailySpend](https://runware.ai/docs/models-api/account-management#response-usage-model-meta-avgdailyspend)

- **Path**: `usage.model.meta.avgDailySpend`
- **Type**: `float`
- **Required**: true

Average spend per day. An estimate that drifts between calls.

##### [projectedSpend](https://runware.ai/docs/models-api/account-management#response-usage-model-meta-projectedspend)

- **Path**: `usage.model.meta.projectedSpend`
- **Type**: `float`
- **Required**: true

Projected 30-day spend extrapolated from the window. An estimate that drifts between calls.

#### [apiKey](https://runware.ai/docs/models-api/account-management#response-usage-apikey)

- **Path**: `usage.apiKey`
- **Type**: `object (11 properties)`

Per-key breakdown (from groupBy apiKey).

##### [data](https://runware.ai/docs/models-api/account-management#response-usage-apikey-data)

- **Path**: `usage.apiKey.data`
- **Type**: `array of objects (4 properties)`
- **Required**: true

Rows for this breakdown.

##### [date](https://runware.ai/docs/models-api/account-management#response-usage-apikey-data-date)

- **Path**: `usage.apiKey.data.date`
- **Type**: `string`
- **Format**: `date`

Day bucket.

##### [apiKey](https://runware.ai/docs/models-api/account-management#response-usage-apikey-data-apikey)

- **Path**: `usage.apiKey.data.apiKey`
- **Type**: `string`
- **Required**: true

API key UUID.

##### [count](https://runware.ai/docs/models-api/account-management#response-usage-apikey-data-count)

- **Path**: `usage.apiKey.data.count`
- **Type**: `integer`
- **Required**: true

Number of requests in this bucket.

##### [spend](https://runware.ai/docs/models-api/account-management#response-usage-apikey-data-spend)

- **Path**: `usage.apiKey.data.spend`
- **Type**: `float`
- **Required**: true

Amount spent in this bucket.

##### [meta](https://runware.ai/docs/models-api/account-management#response-usage-apikey-meta)

- **Path**: `usage.apiKey.meta`
- **Type**: `object (5 properties)`
- **Required**: true

Roll-up totals for a breakdown. Which fields are present depends on the operation.

##### [totalRequests](https://runware.ai/docs/models-api/account-management#response-usage-apikey-meta-totalrequests)

- **Path**: `usage.apiKey.meta.totalRequests`
- **Type**: `integer`
- **Required**: true

Total requests across the window.

##### [totalResults](https://runware.ai/docs/models-api/account-management#response-usage-apikey-meta-totalresults)

- **Path**: `usage.apiKey.meta.totalResults`
- **Type**: `integer`
- **Required**: true

Total results produced across the window.

##### [totalSpend](https://runware.ai/docs/models-api/account-management#response-usage-apikey-meta-totalspend)

- **Path**: `usage.apiKey.meta.totalSpend`
- **Type**: `float`
- **Required**: true

Total spend across the window.

##### [avgDailySpend](https://runware.ai/docs/models-api/account-management#response-usage-apikey-meta-avgdailyspend)

- **Path**: `usage.apiKey.meta.avgDailySpend`
- **Type**: `float`
- **Required**: true

Average spend per day. An estimate that drifts between calls.

##### [projectedSpend](https://runware.ai/docs/models-api/account-management#response-usage-apikey-meta-projectedspend)

- **Path**: `usage.apiKey.meta.projectedSpend`
- **Type**: `float`
- **Required**: true

Projected 30-day spend extrapolated from the window. An estimate that drifts between calls.

## getUsagePerformance

How fast the account's models run. For a date window, each `model` row reports the **average, p50, p90, p95, and p99 inference time** in seconds, so you can track tail latency per model.

Percentiles are only meaningful within a single model, so the data lives in the `model` breakdown and the `timeseries` and `apiKey` breakdowns **come back empty**.

### Request

**TypeScript**:

```typescript
import { createClient } from '@runware/sdk'

const client = await createClient({ apiKey: process.env.RUNWARE_API_KEY })

const result = await client.accountManagement({
  operation: 'getUsagePerformance',
  startDate: '2026-07-01',
  endDate: '2026-07-06',
  groupBy: [
    'date',
    'model'
  ]
})
```

**Python**:

```python
import asyncio
import os

from runware import Runware

async def main():
    async with Runware(api_key=os.environ["RUNWARE_API_KEY"]) as client:
        result = await client.account_management({
            "operation": "getUsagePerformance",
            "startDate": "2026-07-01",
            "endDate": "2026-07-06",
            "groupBy": [
                "date",
                "model"
            ]
        })

asyncio.run(main())
```

**cURL**:

```bash
curl https://api.runware.ai/v1 \
  -H "Authorization: Bearer $RUNWARE_API_KEY" \
  -H "Content-Type: application/json" \
  -d '[
    {
      "taskType": "accountManagement",
      "taskUUID": "ed936635-488f-48c2-8c4d-dbf117c8a7b1",
      "operation": "getUsagePerformance",
      "startDate": "2026-07-01",
      "endDate": "2026-07-06",
      "groupBy": [
        "date",
        "model"
      ]
    }
  ]'
```

**CLI**:

```bash
runware account getUsagePerformance
```

**JSON**:

```json
{
  "taskType": "accountManagement",
  "taskUUID": "ed936635-488f-48c2-8c4d-dbf117c8a7b1",
  "operation": "getUsagePerformance",
  "startDate": "2026-07-01",
  "endDate": "2026-07-06",
  "groupBy": [
    "date",
    "model"
  ]
}
```

---

### [taskType](https://runware.ai/docs/models-api/account-management#request-tasktype)

- **Type**: `string`
- **Required**: true
- **Value**: `accountManagement`

Identifier for the type of task being performed.

### [taskUUID](https://runware.ai/docs/models-api/account-management#request-taskuuid)

- **Type**: `string`
- **Required**: true
- **Format**: `UUID v4`

UUID v4 identifier for tracking tasks and matching async responses. Must be unique per task.

### [operation](https://runware.ai/docs/models-api/account-management#request-operation)

- **Type**: `string`
- **Required**: true
- **Value**: `getUsagePerformance`

The specific account management operation to perform.

### [startDate](https://runware.ai/docs/models-api/account-management#request-startdate)

- **Type**: `string`
- **Format**: `date`

Start of the usage window (inclusive).

### [endDate](https://runware.ai/docs/models-api/account-management#request-enddate)

- **Type**: `string`
- **Format**: `date`

End of the usage window (inclusive). Must be on or after startDate, and the span must not exceed 30 days.

### [models](https://runware.ai/docs/models-api/account-management#request-models)

- **Type**: `array of strings`
- **Max items**: `100`

Restrict usage to these model AIRs. Defaults to all models.

### [apiKeys](https://runware.ai/docs/models-api/account-management#request-apikeys)

- **Type**: `array of strings`
- **Max items**: `100`

Restrict usage to these API key UUIDs. Defaults to all keys.

### [groupBy](https://runware.ai/docs/models-api/account-management#request-groupby)

- **Type**: `array of strings`
- **Default**: `date,model`

Breakdowns to return.

### [timezone](https://runware.ai/docs/models-api/account-management#request-timezone)

- **Type**: `string`
- **Default**: `UTC`

IANA timezone name used for day-bucketing.

### Response

```json
{
  "data": [
    {
      "taskType": "accountManagement",
      "taskUUID": "ed936635-488f-48c2-8c4d-dbf117c8a7b1",
      "operation": "getUsagePerformance",
      "startDate": "2026-07-01",
      "endDate": "2026-07-06",
      "usage": {
        "model": {
          "data": [{ "date": "2026-07-03", "model": "bytedance:video-upscaler@standard", "modelName": "Bytedance Video Upscaler", "avgInferenceTime": 134.8486, "p50InferenceTime": 144.49, "p90InferenceTime": 226.245, "p95InferenceTime": 258.93, "p99InferenceTime": 291.6665 }],
          "meta": { "totalRequests": 164, "totalResults": 164, "totalSpend": 1.6226, "avgDailySpend": 0.2704, "projectedSpend": 8.38, "avgInferenceTime": 134.8486, "p50InferenceTime": 144.49, "p90InferenceTime": 226.245, "p95InferenceTime": 258.93, "p99InferenceTime": 291.6665 }
        }
      }
    }
  ]
}
```

---

### [taskType](https://runware.ai/docs/models-api/account-management#response-tasktype)

- **Type**: `string`
- **Required**: true
- **Value**: `accountManagement`

Identifier for the type of task this response belongs to.

### [taskUUID](https://runware.ai/docs/models-api/account-management#response-taskuuid)

- **Type**: `string`
- **Required**: true
- **Format**: `UUID v4`

UUID v4 identifier echoed from the original request, used to match async responses to their tasks.

### [operation](https://runware.ai/docs/models-api/account-management#response-operation)

- **Type**: `string`
- **Required**: true
- **Value**: `getUsagePerformance`

The account management operation that produced this response.

### [startDate](https://runware.ai/docs/models-api/account-management#response-startdate)

- **Type**: `string`
- **Required**: true
- **Format**: `date`

Start of the returned window (inclusive).

### [endDate](https://runware.ai/docs/models-api/account-management#response-enddate)

- **Type**: `string`
- **Required**: true
- **Format**: `date`

End of the returned window (inclusive).

### [usage](https://runware.ai/docs/models-api/account-management#response-usage)

- **Path**: `usage.timeseries`
- **Type**: `object (60 properties)`
- **Required**: true

Account usage statistics.

#### [timeseries](https://runware.ai/docs/models-api/account-management#response-usage-timeseries)

- **Path**: `usage.timeseries`
- **Type**: `object (18 properties)`

Per-day breakdown (from groupBy date).

##### [data](https://runware.ai/docs/models-api/account-management#response-usage-timeseries-data)

- **Path**: `usage.timeseries.data`
- **Type**: `array of objects (6 properties)`
- **Required**: true

Rows for this breakdown.

##### [date](https://runware.ai/docs/models-api/account-management#response-usage-timeseries-data-date)

- **Path**: `usage.timeseries.data.date`
- **Type**: `string`
- **Required**: true
- **Format**: `date`

Day bucket.

##### [avgInferenceTime](https://runware.ai/docs/models-api/account-management#response-usage-timeseries-data-avginferencetime)

- **Path**: `usage.timeseries.data.avgInferenceTime`
- **Type**: `float | null`
- **Required**: true

Average inference time in seconds, or null when there were no inferences.

##### [p50InferenceTime](https://runware.ai/docs/models-api/account-management#response-usage-timeseries-data-p50inferencetime)

- **Path**: `usage.timeseries.data.p50InferenceTime`
- **Type**: `float | null`
- **Required**: true

Median inference time in seconds, or null when there were no inferences.

##### [p90InferenceTime](https://runware.ai/docs/models-api/account-management#response-usage-timeseries-data-p90inferencetime)

- **Path**: `usage.timeseries.data.p90InferenceTime`
- **Type**: `float | null`
- **Required**: true

90th-percentile inference time in seconds, or null when there were no inferences.

##### [p95InferenceTime](https://runware.ai/docs/models-api/account-management#response-usage-timeseries-data-p95inferencetime)

- **Path**: `usage.timeseries.data.p95InferenceTime`
- **Type**: `float | null`
- **Required**: true

95th-percentile inference time in seconds, or null when there were no inferences.

##### [p99InferenceTime](https://runware.ai/docs/models-api/account-management#response-usage-timeseries-data-p99inferencetime)

- **Path**: `usage.timeseries.data.p99InferenceTime`
- **Type**: `float | null`
- **Required**: true

99th-percentile inference time in seconds, or null when there were no inferences.

##### [meta](https://runware.ai/docs/models-api/account-management#response-usage-timeseries-meta)

- **Path**: `usage.timeseries.meta`
- **Type**: `object (10 properties)`
- **Required**: true

Roll-up totals for a breakdown. Which fields are present depends on the operation.

##### [totalRequests](https://runware.ai/docs/models-api/account-management#response-usage-timeseries-meta-totalrequests)

- **Path**: `usage.timeseries.meta.totalRequests`
- **Type**: `integer`

Total requests across the window.

##### [totalResults](https://runware.ai/docs/models-api/account-management#response-usage-timeseries-meta-totalresults)

- **Path**: `usage.timeseries.meta.totalResults`
- **Type**: `integer`

Total results produced across the window.

##### [totalSpend](https://runware.ai/docs/models-api/account-management#response-usage-timeseries-meta-totalspend)

- **Path**: `usage.timeseries.meta.totalSpend`
- **Type**: `float`

Total spend across the window.

##### [avgDailySpend](https://runware.ai/docs/models-api/account-management#response-usage-timeseries-meta-avgdailyspend)

- **Path**: `usage.timeseries.meta.avgDailySpend`
- **Type**: `float`

Average spend per day. An estimate that drifts between calls.

##### [projectedSpend](https://runware.ai/docs/models-api/account-management#response-usage-timeseries-meta-projectedspend)

- **Path**: `usage.timeseries.meta.projectedSpend`
- **Type**: `float`

Projected 30-day spend extrapolated from the window. An estimate that drifts between calls.

##### [avgInferenceTime](https://runware.ai/docs/models-api/account-management#response-usage-timeseries-meta-avginferencetime)

- **Path**: `usage.timeseries.meta.avgInferenceTime`
- **Type**: `float`

Average inference time in seconds.

##### [p50InferenceTime](https://runware.ai/docs/models-api/account-management#response-usage-timeseries-meta-p50inferencetime)

- **Path**: `usage.timeseries.meta.p50InferenceTime`
- **Type**: `float`

Median inference time in seconds.

##### [p90InferenceTime](https://runware.ai/docs/models-api/account-management#response-usage-timeseries-meta-p90inferencetime)

- **Path**: `usage.timeseries.meta.p90InferenceTime`
- **Type**: `float`

90th-percentile inference time in seconds.

##### [p95InferenceTime](https://runware.ai/docs/models-api/account-management#response-usage-timeseries-meta-p95inferencetime)

- **Path**: `usage.timeseries.meta.p95InferenceTime`
- **Type**: `float`

95th-percentile inference time in seconds.

##### [p99InferenceTime](https://runware.ai/docs/models-api/account-management#response-usage-timeseries-meta-p99inferencetime)

- **Path**: `usage.timeseries.meta.p99InferenceTime`
- **Type**: `float`

99th-percentile inference time in seconds.

#### [model](https://runware.ai/docs/models-api/account-management#response-usage-model)

- **Path**: `usage.model`
- **Type**: `object (20 properties)`

Per-model breakdown (from groupBy model).

##### [data](https://runware.ai/docs/models-api/account-management#response-usage-model-data)

- **Path**: `usage.model.data`
- **Type**: `array of objects (8 properties)`
- **Required**: true

Rows for this breakdown.

##### [date](https://runware.ai/docs/models-api/account-management#response-usage-model-data-date)

- **Path**: `usage.model.data.date`
- **Type**: `string`
- **Format**: `date`

Day bucket.

##### [model](https://runware.ai/docs/models-api/account-management#response-usage-model-data-model)

- **Path**: `usage.model.data.model`
- **Type**: `string`
- **Required**: true

Model AIR.

##### [modelName](https://runware.ai/docs/models-api/account-management#response-usage-model-data-modelname)

- **Path**: `usage.model.data.modelName`
- **Type**: `string`
- **Required**: true

Human-friendly model name. Falls back to the AIR when none exists.

##### [avgInferenceTime](https://runware.ai/docs/models-api/account-management#response-usage-model-data-avginferencetime)

- **Path**: `usage.model.data.avgInferenceTime`
- **Type**: `float | null`
- **Required**: true

Average inference time in seconds, or null when there were no inferences.

##### [p50InferenceTime](https://runware.ai/docs/models-api/account-management#response-usage-model-data-p50inferencetime)

- **Path**: `usage.model.data.p50InferenceTime`
- **Type**: `float | null`
- **Required**: true

Median inference time in seconds, or null when there were no inferences.

##### [p90InferenceTime](https://runware.ai/docs/models-api/account-management#response-usage-model-data-p90inferencetime)

- **Path**: `usage.model.data.p90InferenceTime`
- **Type**: `float | null`
- **Required**: true

90th-percentile inference time in seconds, or null when there were no inferences.

##### [p95InferenceTime](https://runware.ai/docs/models-api/account-management#response-usage-model-data-p95inferencetime)

- **Path**: `usage.model.data.p95InferenceTime`
- **Type**: `float | null`
- **Required**: true

95th-percentile inference time in seconds, or null when there were no inferences.

##### [p99InferenceTime](https://runware.ai/docs/models-api/account-management#response-usage-model-data-p99inferencetime)

- **Path**: `usage.model.data.p99InferenceTime`
- **Type**: `float | null`
- **Required**: true

99th-percentile inference time in seconds, or null when there were no inferences.

##### [meta](https://runware.ai/docs/models-api/account-management#response-usage-model-meta)

- **Path**: `usage.model.meta`
- **Type**: `object (10 properties)`
- **Required**: true

Roll-up totals for a breakdown. Which fields are present depends on the operation.

##### [totalRequests](https://runware.ai/docs/models-api/account-management#response-usage-model-meta-totalrequests)

- **Path**: `usage.model.meta.totalRequests`
- **Type**: `integer`
- **Required**: true

Total requests across the window.

##### [totalResults](https://runware.ai/docs/models-api/account-management#response-usage-model-meta-totalresults)

- **Path**: `usage.model.meta.totalResults`
- **Type**: `integer`
- **Required**: true

Total results produced across the window.

##### [totalSpend](https://runware.ai/docs/models-api/account-management#response-usage-model-meta-totalspend)

- **Path**: `usage.model.meta.totalSpend`
- **Type**: `float`
- **Required**: true

Total spend across the window.

##### [avgDailySpend](https://runware.ai/docs/models-api/account-management#response-usage-model-meta-avgdailyspend)

- **Path**: `usage.model.meta.avgDailySpend`
- **Type**: `float`
- **Required**: true

Average spend per day. An estimate that drifts between calls.

##### [projectedSpend](https://runware.ai/docs/models-api/account-management#response-usage-model-meta-projectedspend)

- **Path**: `usage.model.meta.projectedSpend`
- **Type**: `float`
- **Required**: true

Projected 30-day spend extrapolated from the window. An estimate that drifts between calls.

##### [avgInferenceTime](https://runware.ai/docs/models-api/account-management#response-usage-model-meta-avginferencetime)

- **Path**: `usage.model.meta.avgInferenceTime`
- **Type**: `float`
- **Required**: true

Average inference time in seconds.

##### [p50InferenceTime](https://runware.ai/docs/models-api/account-management#response-usage-model-meta-p50inferencetime)

- **Path**: `usage.model.meta.p50InferenceTime`
- **Type**: `float`
- **Required**: true

Median inference time in seconds.

##### [p90InferenceTime](https://runware.ai/docs/models-api/account-management#response-usage-model-meta-p90inferencetime)

- **Path**: `usage.model.meta.p90InferenceTime`
- **Type**: `float`
- **Required**: true

90th-percentile inference time in seconds.

##### [p95InferenceTime](https://runware.ai/docs/models-api/account-management#response-usage-model-meta-p95inferencetime)

- **Path**: `usage.model.meta.p95InferenceTime`
- **Type**: `float`
- **Required**: true

95th-percentile inference time in seconds.

##### [p99InferenceTime](https://runware.ai/docs/models-api/account-management#response-usage-model-meta-p99inferencetime)

- **Path**: `usage.model.meta.p99InferenceTime`
- **Type**: `float`
- **Required**: true

99th-percentile inference time in seconds.

#### [apiKey](https://runware.ai/docs/models-api/account-management#response-usage-apikey)

- **Path**: `usage.apiKey`
- **Type**: `object (19 properties)`

Per-key breakdown (from groupBy apiKey).

##### [data](https://runware.ai/docs/models-api/account-management#response-usage-apikey-data)

- **Path**: `usage.apiKey.data`
- **Type**: `array of objects (7 properties)`
- **Required**: true

Rows for this breakdown.

##### [date](https://runware.ai/docs/models-api/account-management#response-usage-apikey-data-date)

- **Path**: `usage.apiKey.data.date`
- **Type**: `string`
- **Format**: `date`

Day bucket.

##### [apiKey](https://runware.ai/docs/models-api/account-management#response-usage-apikey-data-apikey)

- **Path**: `usage.apiKey.data.apiKey`
- **Type**: `string`
- **Required**: true

API key UUID.

##### [avgInferenceTime](https://runware.ai/docs/models-api/account-management#response-usage-apikey-data-avginferencetime)

- **Path**: `usage.apiKey.data.avgInferenceTime`
- **Type**: `float | null`
- **Required**: true

Average inference time in seconds, or null when there were no inferences.

##### [p50InferenceTime](https://runware.ai/docs/models-api/account-management#response-usage-apikey-data-p50inferencetime)

- **Path**: `usage.apiKey.data.p50InferenceTime`
- **Type**: `float | null`
- **Required**: true

Median inference time in seconds, or null when there were no inferences.

##### [p90InferenceTime](https://runware.ai/docs/models-api/account-management#response-usage-apikey-data-p90inferencetime)

- **Path**: `usage.apiKey.data.p90InferenceTime`
- **Type**: `float | null`
- **Required**: true

90th-percentile inference time in seconds, or null when there were no inferences.

##### [p95InferenceTime](https://runware.ai/docs/models-api/account-management#response-usage-apikey-data-p95inferencetime)

- **Path**: `usage.apiKey.data.p95InferenceTime`
- **Type**: `float | null`
- **Required**: true

95th-percentile inference time in seconds, or null when there were no inferences.

##### [p99InferenceTime](https://runware.ai/docs/models-api/account-management#response-usage-apikey-data-p99inferencetime)

- **Path**: `usage.apiKey.data.p99InferenceTime`
- **Type**: `float | null`
- **Required**: true

99th-percentile inference time in seconds, or null when there were no inferences.

##### [meta](https://runware.ai/docs/models-api/account-management#response-usage-apikey-meta)

- **Path**: `usage.apiKey.meta`
- **Type**: `object (10 properties)`
- **Required**: true

Roll-up totals for a breakdown. Which fields are present depends on the operation.

##### [totalRequests](https://runware.ai/docs/models-api/account-management#response-usage-apikey-meta-totalrequests)

- **Path**: `usage.apiKey.meta.totalRequests`
- **Type**: `integer`

Total requests across the window.

##### [totalResults](https://runware.ai/docs/models-api/account-management#response-usage-apikey-meta-totalresults)

- **Path**: `usage.apiKey.meta.totalResults`
- **Type**: `integer`

Total results produced across the window.

##### [totalSpend](https://runware.ai/docs/models-api/account-management#response-usage-apikey-meta-totalspend)

- **Path**: `usage.apiKey.meta.totalSpend`
- **Type**: `float`

Total spend across the window.

##### [avgDailySpend](https://runware.ai/docs/models-api/account-management#response-usage-apikey-meta-avgdailyspend)

- **Path**: `usage.apiKey.meta.avgDailySpend`
- **Type**: `float`

Average spend per day. An estimate that drifts between calls.

##### [projectedSpend](https://runware.ai/docs/models-api/account-management#response-usage-apikey-meta-projectedspend)

- **Path**: `usage.apiKey.meta.projectedSpend`
- **Type**: `float`

Projected 30-day spend extrapolated from the window. An estimate that drifts between calls.

##### [avgInferenceTime](https://runware.ai/docs/models-api/account-management#response-usage-apikey-meta-avginferencetime)

- **Path**: `usage.apiKey.meta.avgInferenceTime`
- **Type**: `float`

Average inference time in seconds.

##### [p50InferenceTime](https://runware.ai/docs/models-api/account-management#response-usage-apikey-meta-p50inferencetime)

- **Path**: `usage.apiKey.meta.p50InferenceTime`
- **Type**: `float`

Median inference time in seconds.

##### [p90InferenceTime](https://runware.ai/docs/models-api/account-management#response-usage-apikey-meta-p90inferencetime)

- **Path**: `usage.apiKey.meta.p90InferenceTime`
- **Type**: `float`

90th-percentile inference time in seconds.

##### [p95InferenceTime](https://runware.ai/docs/models-api/account-management#response-usage-apikey-meta-p95inferencetime)

- **Path**: `usage.apiKey.meta.p95InferenceTime`
- **Type**: `float`

95th-percentile inference time in seconds.

##### [p99InferenceTime](https://runware.ai/docs/models-api/account-management#response-usage-apikey-meta-p99inferencetime)

- **Path**: `usage.apiKey.meta.p99InferenceTime`
- **Type**: `float`

99th-percentile inference time in seconds.

## getUsageErrors

Reliability, sliced the same way `getUsageActivity` slices spend. Each row splits failures into **client errors** (`4xx`) and **server errors** (`5xx`), and the `meta` roll-up has the window's `totalErrors` and an `errorRate` as a percentage.

Group by `model` or `apiKey` to see **which one is failing**.

### Request

**TypeScript**:

```typescript
import { createClient } from '@runware/sdk'

const client = await createClient({ apiKey: process.env.RUNWARE_API_KEY })

const result = await client.accountManagement({
  operation: 'getUsageErrors',
  startDate: '2026-07-01',
  endDate: '2026-07-06',
  groupBy: [
    'date',
    'model'
  ]
})
```

**Python**:

```python
import asyncio
import os

from runware import Runware

async def main():
    async with Runware(api_key=os.environ["RUNWARE_API_KEY"]) as client:
        result = await client.account_management({
            "operation": "getUsageErrors",
            "startDate": "2026-07-01",
            "endDate": "2026-07-06",
            "groupBy": [
                "date",
                "model"
            ]
        })

asyncio.run(main())
```

**cURL**:

```bash
curl https://api.runware.ai/v1 \
  -H "Authorization: Bearer $RUNWARE_API_KEY" \
  -H "Content-Type: application/json" \
  -d '[
    {
      "taskType": "accountManagement",
      "taskUUID": "cb460b4c-0d63-4fe2-9694-2115b2ce2161",
      "operation": "getUsageErrors",
      "startDate": "2026-07-01",
      "endDate": "2026-07-06",
      "groupBy": [
        "date",
        "model"
      ]
    }
  ]'
```

**CLI**:

```bash
runware account getUsageErrors
```

**JSON**:

```json
{
  "taskType": "accountManagement",
  "taskUUID": "cb460b4c-0d63-4fe2-9694-2115b2ce2161",
  "operation": "getUsageErrors",
  "startDate": "2026-07-01",
  "endDate": "2026-07-06",
  "groupBy": [
    "date",
    "model"
  ]
}
```

---

### [taskType](https://runware.ai/docs/models-api/account-management#request-tasktype)

- **Type**: `string`
- **Required**: true
- **Value**: `accountManagement`

Identifier for the type of task being performed.

### [taskUUID](https://runware.ai/docs/models-api/account-management#request-taskuuid)

- **Type**: `string`
- **Required**: true
- **Format**: `UUID v4`

UUID v4 identifier for tracking tasks and matching async responses. Must be unique per task.

### [operation](https://runware.ai/docs/models-api/account-management#request-operation)

- **Type**: `string`
- **Required**: true
- **Value**: `getUsageErrors`

The specific account management operation to perform.

### [startDate](https://runware.ai/docs/models-api/account-management#request-startdate)

- **Type**: `string`
- **Format**: `date`

Start of the usage window (inclusive).

### [endDate](https://runware.ai/docs/models-api/account-management#request-enddate)

- **Type**: `string`
- **Format**: `date`

End of the usage window (inclusive). Must be on or after startDate, and the span must not exceed 30 days.

### [models](https://runware.ai/docs/models-api/account-management#request-models)

- **Type**: `array of strings`
- **Max items**: `100`

Restrict usage to these model AIRs. Defaults to all models.

### [apiKeys](https://runware.ai/docs/models-api/account-management#request-apikeys)

- **Type**: `array of strings`
- **Max items**: `100`

Restrict usage to these API key UUIDs. Defaults to all keys.

### [groupBy](https://runware.ai/docs/models-api/account-management#request-groupby)

- **Type**: `array of strings`
- **Default**: `date,model`

Breakdowns to return.

### [timezone](https://runware.ai/docs/models-api/account-management#request-timezone)

- **Type**: `string`
- **Default**: `UTC`

IANA timezone name used for day-bucketing.

### Response

```json
{
  "data": [
    {
      "taskType": "accountManagement",
      "taskUUID": "cb460b4c-0d63-4fe2-9694-2115b2ce2161",
      "operation": "getUsageErrors",
      "startDate": "2026-07-01",
      "endDate": "2026-07-06",
      "usage": {
        "timeseries": {
          "data": [{ "date": "2026-07-03", "clientErrors": 126, "serverErrors": 0 }],
          "meta": { "totalErrors": 128, "errorRate": 78.05 }
        },
        "model": {
          "data": [{ "date": "2026-07-03", "model": "bytedance:video-upscaler@standard", "modelName": "Bytedance Video Upscaler", "clientErrors": 126, "serverErrors": 0 }],
          "meta": { "totalErrors": 128, "errorRate": 78.05 }
        }
      }
    }
  ]
}
```

---

### [taskType](https://runware.ai/docs/models-api/account-management#response-tasktype)

- **Type**: `string`
- **Required**: true
- **Value**: `accountManagement`

Identifier for the type of task this response belongs to.

### [taskUUID](https://runware.ai/docs/models-api/account-management#response-taskuuid)

- **Type**: `string`
- **Required**: true
- **Format**: `UUID v4`

UUID v4 identifier echoed from the original request, used to match async responses to their tasks.

### [operation](https://runware.ai/docs/models-api/account-management#response-operation)

- **Type**: `string`
- **Required**: true
- **Value**: `getUsageErrors`

The account management operation that produced this response.

### [startDate](https://runware.ai/docs/models-api/account-management#response-startdate)

- **Type**: `string`
- **Required**: true
- **Format**: `date`

Start of the returned window (inclusive).

### [endDate](https://runware.ai/docs/models-api/account-management#response-enddate)

- **Type**: `string`
- **Required**: true
- **Format**: `date`

End of the returned window (inclusive).

### [usage](https://runware.ai/docs/models-api/account-management#response-usage)

- **Path**: `usage.timeseries`
- **Type**: `object (27 properties)`
- **Required**: true

Account usage statistics.

#### [timeseries](https://runware.ai/docs/models-api/account-management#response-usage-timeseries)

- **Path**: `usage.timeseries`
- **Type**: `object (7 properties)`

Per-day breakdown (from groupBy date).

##### [data](https://runware.ai/docs/models-api/account-management#response-usage-timeseries-data)

- **Path**: `usage.timeseries.data`
- **Type**: `array of objects (3 properties)`
- **Required**: true

Rows for this breakdown.

##### [date](https://runware.ai/docs/models-api/account-management#response-usage-timeseries-data-date)

- **Path**: `usage.timeseries.data.date`
- **Type**: `string`
- **Required**: true
- **Format**: `date`

Day bucket.

##### [clientErrors](https://runware.ai/docs/models-api/account-management#response-usage-timeseries-data-clienterrors)

- **Path**: `usage.timeseries.data.clientErrors`
- **Type**: `integer`
- **Required**: true

Number of 4xx (client) errors in this bucket.

##### [serverErrors](https://runware.ai/docs/models-api/account-management#response-usage-timeseries-data-servererrors)

- **Path**: `usage.timeseries.data.serverErrors`
- **Type**: `integer`
- **Required**: true

Number of 5xx (server) errors in this bucket.

##### [meta](https://runware.ai/docs/models-api/account-management#response-usage-timeseries-meta)

- **Path**: `usage.timeseries.meta`
- **Type**: `object (2 properties)`
- **Required**: true

Roll-up totals for a breakdown. Which fields are present depends on the operation.

##### [totalErrors](https://runware.ai/docs/models-api/account-management#response-usage-timeseries-meta-totalerrors)

- **Path**: `usage.timeseries.meta.totalErrors`
- **Type**: `integer`
- **Required**: true

Total errors across the window.

##### [errorRate](https://runware.ai/docs/models-api/account-management#response-usage-timeseries-meta-errorrate)

- **Path**: `usage.timeseries.meta.errorRate`
- **Type**: `float`
- **Required**: true

Error rate across the window, as a percentage.

#### [model](https://runware.ai/docs/models-api/account-management#response-usage-model)

- **Path**: `usage.model`
- **Type**: `object (9 properties)`

Per-model breakdown (from groupBy model).

##### [data](https://runware.ai/docs/models-api/account-management#response-usage-model-data)

- **Path**: `usage.model.data`
- **Type**: `array of objects (5 properties)`
- **Required**: true

Rows for this breakdown.

##### [date](https://runware.ai/docs/models-api/account-management#response-usage-model-data-date)

- **Path**: `usage.model.data.date`
- **Type**: `string`
- **Format**: `date`

Day bucket.

##### [model](https://runware.ai/docs/models-api/account-management#response-usage-model-data-model)

- **Path**: `usage.model.data.model`
- **Type**: `string`
- **Required**: true

Model AIR.

##### [modelName](https://runware.ai/docs/models-api/account-management#response-usage-model-data-modelname)

- **Path**: `usage.model.data.modelName`
- **Type**: `string`
- **Required**: true

Human-friendly model name. Falls back to the AIR when none exists.

##### [clientErrors](https://runware.ai/docs/models-api/account-management#response-usage-model-data-clienterrors)

- **Path**: `usage.model.data.clientErrors`
- **Type**: `integer`
- **Required**: true

Number of 4xx (client) errors in this bucket.

##### [serverErrors](https://runware.ai/docs/models-api/account-management#response-usage-model-data-servererrors)

- **Path**: `usage.model.data.serverErrors`
- **Type**: `integer`
- **Required**: true

Number of 5xx (server) errors in this bucket.

##### [meta](https://runware.ai/docs/models-api/account-management#response-usage-model-meta)

- **Path**: `usage.model.meta`
- **Type**: `object (2 properties)`
- **Required**: true

Roll-up totals for a breakdown. Which fields are present depends on the operation.

##### [totalErrors](https://runware.ai/docs/models-api/account-management#response-usage-model-meta-totalerrors)

- **Path**: `usage.model.meta.totalErrors`
- **Type**: `integer`
- **Required**: true

Total errors across the window.

##### [errorRate](https://runware.ai/docs/models-api/account-management#response-usage-model-meta-errorrate)

- **Path**: `usage.model.meta.errorRate`
- **Type**: `float`
- **Required**: true

Error rate across the window, as a percentage.

#### [apiKey](https://runware.ai/docs/models-api/account-management#response-usage-apikey)

- **Path**: `usage.apiKey`
- **Type**: `object (8 properties)`

Per-key breakdown (from groupBy apiKey).

##### [data](https://runware.ai/docs/models-api/account-management#response-usage-apikey-data)

- **Path**: `usage.apiKey.data`
- **Type**: `array of objects (4 properties)`
- **Required**: true

Rows for this breakdown.

##### [date](https://runware.ai/docs/models-api/account-management#response-usage-apikey-data-date)

- **Path**: `usage.apiKey.data.date`
- **Type**: `string`
- **Format**: `date`

Day bucket.

##### [apiKey](https://runware.ai/docs/models-api/account-management#response-usage-apikey-data-apikey)

- **Path**: `usage.apiKey.data.apiKey`
- **Type**: `string`
- **Required**: true

API key UUID.

##### [clientErrors](https://runware.ai/docs/models-api/account-management#response-usage-apikey-data-clienterrors)

- **Path**: `usage.apiKey.data.clientErrors`
- **Type**: `integer`
- **Required**: true

Number of 4xx (client) errors in this bucket.

##### [serverErrors](https://runware.ai/docs/models-api/account-management#response-usage-apikey-data-servererrors)

- **Path**: `usage.apiKey.data.serverErrors`
- **Type**: `integer`
- **Required**: true

Number of 5xx (server) errors in this bucket.

##### [meta](https://runware.ai/docs/models-api/account-management#response-usage-apikey-meta)

- **Path**: `usage.apiKey.meta`
- **Type**: `object (2 properties)`
- **Required**: true

Roll-up totals for a breakdown. Which fields are present depends on the operation.

##### [totalErrors](https://runware.ai/docs/models-api/account-management#response-usage-apikey-meta-totalerrors)

- **Path**: `usage.apiKey.meta.totalErrors`
- **Type**: `integer`
- **Required**: true

Total errors across the window.

##### [errorRate](https://runware.ai/docs/models-api/account-management#response-usage-apikey-meta-errorrate)

- **Path**: `usage.apiKey.meta.errorRate`
- **Type**: `float`
- **Required**: true

Error rate across the window, as a percentage.

---

## Media Storage

- **URL:** https://runware.ai/docs/models-api/media-storage
- **Description:** Upload media to your Runware storage or delete it by UUID, for any image, video, audio, or 3D model input reused across the API.

## Introduction

The `mediaStorage` task **stores media in your Runware account and returns a reusable UUID**, so you can hand an image, video, audio, or 3D model to any task that accepts media inputs without re-uploading it each time. It also **deletes stored media** when you no longer need it.

Every call is a single `operation`, either an `upload` or a `delete`, sent as one task object in the usual request array.

## Upload

An `upload` takes the media as a **publicly accessible URL, a data URI, or a base64 string**, stores it, and returns a `mediaUUID` and `mediaURL` you can reuse as input anywhere in the API.

### Request

**TypeScript**:

```typescript
import { createClient } from '@runware/sdk'

const client = await createClient({ apiKey: process.env.RUNWARE_API_KEY })

const result = await client.mediaStorage({
  operation: 'upload',
  media: 'data:image/png;base64,iVBORw0KGgo...'
})
```

**Python**:

```python
import asyncio
import os

from runware import Runware

async def main():
    async with Runware(api_key=os.environ["RUNWARE_API_KEY"]) as client:
        result = await client.media_storage({
            "operation": "upload",
            "media": "data:image/png;base64,iVBORw0KGgo..."
        })

asyncio.run(main())
```

**cURL**:

```bash
curl https://api.runware.ai/v1 \
  -H "Authorization: Bearer $RUNWARE_API_KEY" \
  -H "Content-Type: application/json" \
  -d '[
    {
      "taskType": "mediaStorage",
      "taskUUID": "50836053-a0ee-4cf5-b9d6-ae7c5d140ada",
      "operation": "upload",
      "media": "data:image/png;base64,iVBORw0KGgo..."
    }
  ]'
```

**CLI**:

```bash
runware media upload "data:image/png;base64,iVBORw0KGgo..."
```

**JSON**:

```json
{
  "taskType": "mediaStorage",
  "taskUUID": "50836053-a0ee-4cf5-b9d6-ae7c5d140ada",
  "operation": "upload",
  "media": "data:image/png;base64,iVBORw0KGgo..."
}
```

---

### [taskType](https://runware.ai/docs/models-api/media-storage#request-tasktype)

- **Type**: `string`
- **Required**: true
- **Value**: `mediaStorage`

Identifier for the type of task being performed.

### [taskUUID](https://runware.ai/docs/models-api/media-storage#request-taskuuid)

- **Type**: `string`
- **Required**: true
- **Format**: `UUID v4`

UUID v4 identifier for tracking tasks and matching async responses. Must be unique per task.

### [operation](https://runware.ai/docs/models-api/media-storage#request-operation)

- **Type**: `string`
- **Required**: true
- **Value**: `upload`

Store new media and return its UUID and URL.

### [media](https://runware.ai/docs/models-api/media-storage#request-media)

- **Type**: `string`
- **Required**: true

For upload, the media as a publicly accessible URL, data URI, or base64 string. For delete, the mediaUUID of the media to remove.

### Response

The response returns the stored media's **UUID and URL**.

```json
{
  "data": [
    {
      "taskType": "mediaStorage",
      "taskUUID": "50836053-a0ee-4cf5-b9d6-ae7c5d140ada",
      "operation": "upload",
      "mediaUUID": "989ba605-1449-4e1e-b462-cd83ec9c1a67",
      "mediaURL": "https://mm.runware.ai/media-storage/ws/2/id/989ba605-1449-4e1e-b462-cd83ec9c1a67.png"
    }
  ]
}
```

---

### [taskType](https://runware.ai/docs/models-api/media-storage#response-tasktype)

- **Type**: `string`
- **Required**: true
- **Value**: `mediaStorage`

Identifier for the type of task this response belongs to.

### [taskUUID](https://runware.ai/docs/models-api/media-storage#response-taskuuid)

- **Type**: `string`
- **Required**: true
- **Format**: `UUID v4`

UUID v4 identifier echoed from the original request, used to match async responses to their tasks.

### [operation](https://runware.ai/docs/models-api/media-storage#response-operation)

- **Type**: `string`
- **Required**: true
- **Value**: `upload`

The media storage operation that produced this response.

### [mediaUUID](https://runware.ai/docs/models-api/media-storage#response-mediauuid)

- **Type**: `string`
- **Required**: true
- **Format**: `UUID v4`

UUID of the stored media.

### [mediaURL](https://runware.ai/docs/models-api/media-storage#response-mediaurl)

- **Type**: `string`
- **Required**: true
- **Format**: `uri`

URL where the stored media is accessible.

## Delete

A `delete` removes media you stored earlier. Pass its `mediaUUID` as the `media` value.

### Request

**TypeScript**:

```typescript
import { createClient } from '@runware/sdk'

const client = await createClient({ apiKey: process.env.RUNWARE_API_KEY })

const result = await client.mediaStorage({
  operation: 'delete',
  media: '989ba605-1449-4e1e-b462-cd83ec9c1a67'
})
```

**Python**:

```python
import asyncio
import os

from runware import Runware

async def main():
    async with Runware(api_key=os.environ["RUNWARE_API_KEY"]) as client:
        result = await client.media_storage({
            "operation": "delete",
            "media": "989ba605-1449-4e1e-b462-cd83ec9c1a67"
        })

asyncio.run(main())
```

**cURL**:

```bash
curl https://api.runware.ai/v1 \
  -H "Authorization: Bearer $RUNWARE_API_KEY" \
  -H "Content-Type: application/json" \
  -d '[
    {
      "taskType": "mediaStorage",
      "taskUUID": "b7e0a3f2-3c1a-4d9e-8f2b-1a2c3d4e5f60",
      "operation": "delete",
      "media": "989ba605-1449-4e1e-b462-cd83ec9c1a67"
    }
  ]'
```

**CLI**:

```bash
runware media delete 989ba605-1449-4e1e-b462-cd83ec9c1a67
```

**JSON**:

```json
{
  "taskType": "mediaStorage",
  "taskUUID": "b7e0a3f2-3c1a-4d9e-8f2b-1a2c3d4e5f60",
  "operation": "delete",
  "media": "989ba605-1449-4e1e-b462-cd83ec9c1a67"
}
```

---

### [taskType](https://runware.ai/docs/models-api/media-storage#request-tasktype)

- **Type**: `string`
- **Required**: true
- **Value**: `mediaStorage`

Identifier for the type of task being performed.

### [taskUUID](https://runware.ai/docs/models-api/media-storage#request-taskuuid)

- **Type**: `string`
- **Required**: true
- **Format**: `UUID v4`

UUID v4 identifier for tracking tasks and matching async responses. Must be unique per task.

### [operation](https://runware.ai/docs/models-api/media-storage#request-operation)

- **Type**: `string`
- **Required**: true
- **Value**: `delete`

Permanently remove previously stored media by its UUID.

### [media](https://runware.ai/docs/models-api/media-storage#request-media)

- **Type**: `string`
- **Required**: true

For upload, the media as a publicly accessible URL, data URI, or base64 string. For delete, the mediaUUID of the media to remove.

### Response

The response returns the **deleted media's UUID**, so you can confirm what was removed.

```json
{
  "data": [
    {
      "taskType": "mediaStorage",
      "taskUUID": "b7e0a3f2-3c1a-4d9e-8f2b-1a2c3d4e5f60",
      "operation": "delete",
      "mediaUUID": "989ba605-1449-4e1e-b462-cd83ec9c1a67"
    }
  ]
}
```

---

### [taskType](https://runware.ai/docs/models-api/media-storage#response-tasktype)

- **Type**: `string`
- **Required**: true
- **Value**: `mediaStorage`

Identifier for the type of task this response belongs to.

### [taskUUID](https://runware.ai/docs/models-api/media-storage#response-taskuuid)

- **Type**: `string`
- **Required**: true
- **Format**: `UUID v4`

UUID v4 identifier echoed from the original request, used to match async responses to their tasks.

### [operation](https://runware.ai/docs/models-api/media-storage#response-operation)

- **Type**: `string`
- **Required**: true
- **Value**: `delete`

The media storage operation that produced this response.

### [mediaUUID](https://runware.ai/docs/models-api/media-storage#response-mediauuid)

- **Type**: `string`
- **Required**: true
- **Format**: `UUID v4`

UUID of the stored media.

---

## Task Details

- **URL:** https://runware.ai/docs/models-api/task-details
- **Description:** Retrieve the original request and response for any previously executed task. Useful for debugging, recovering past results, and auditing API interactions.

## Introduction

The `getTaskDetails` task retrieves the **complete request and response objects** for any previously executed task. Pass the `taskUUID` of a past task to recover its original request payload and the API response it produced.

It answers two questions: **what exactly did we send**, when a request failed and the payload is in doubt, and **what did we get back**, when the response was never stored on your side.

**The returned `request` and `response` objects are untyped**, because their structure depends on the original task type. They are the whole objects, exactly as they were sent and received.

> [!NOTE]
> The `taskUUID` in this request refers to the UUID of the task you want to inspect. The response returns it along with the original request and response objects.

## Request

The Runware API always accepts an array of objects as input, where each object represents a **specific task to be performed**. The structure of the object varies depending on the type of the task. For this section, we will focus on the parameters related to the **task details task**.

The following JSON snippet shows the basic structure of a request object.

**TypeScript**:

```typescript
import { createClient } from '@runware/sdk'

const client = await createClient({ apiKey: process.env.RUNWARE_API_KEY })

const result = await client.getTaskDetails({
  taskUUID: 'a770f077-f413-47de-9dac-be0b26a35da6'
})
```

**Python**:

```python
import asyncio
import os

from runware import Runware

async def main():
    async with Runware(api_key=os.environ["RUNWARE_API_KEY"]) as client:
        result = await client.get_task_details({
            "taskUUID": "a770f077-f413-47de-9dac-be0b26a35da6"
        })

asyncio.run(main())
```

**cURL**:

```bash
curl https://api.runware.ai/v1 \
  -H "Authorization: Bearer $RUNWARE_API_KEY" \
  -H "Content-Type: application/json" \
  -d '[
    {
      "taskType": "getTaskDetails",
      "taskUUID": "a770f077-f413-47de-9dac-be0b26a35da6"
    }
  ]'
```

**CLI**:

```bash
runware result a770f077-f413-47de-9dac-be0b26a35da6
```

**JSON**:

```json
{
  "taskType": "getTaskDetails",
  "taskUUID": "a770f077-f413-47de-9dac-be0b26a35da6"
}
```

---

### [taskType](https://runware.ai/docs/models-api/task-details#request-tasktype)

- **Type**: `string`
- **Required**: true
- **Value**: `getTaskDetails`

Identifier for the type of task being performed.

### [taskUUID](https://runware.ai/docs/models-api/task-details#request-taskuuid)

- **Type**: `string`
- **Required**: true
- **Format**: `UUID v4`

UUID v4 identifier for tracking tasks and matching async responses. Must be unique per task.

## Response

The response always includes the original `request` array and a `response` object. **The `response` is the full API envelope**, carrying either a `data` array if the task completed or an `errors` array if it failed.

Both objects are untyped because their structure depends on the original task type.

### Successful task

When the original task completed successfully, the `response` object contains a `data` array with the results.

```json
{
  "data": [
    {
      "taskType": "getTaskDetails",
      "taskUUID": "a770f077-f413-47de-9dac-be0b26a35da6",
      "request": [
        {
          "taskType": "imageInference",
          "model": "bfl:flux@3-image-klein",
          "positivePrompt": "a cat",
          "width": 1024,
          "height": 1024,
          "numberResults": 1,
          "includeCost": true,
          "taskUUID": "a770f077-f413-47de-9dac-be0b26a35da6"
        }
      ],
      "response": {
        "data": [
          {
            "taskType": "imageInference",
            "taskUUID": "a770f077-f413-47de-9dac-be0b26a35da6",
            "imageUUID": "77da2d99-a6d3-44d9-b8c0-ae9fb06b6200",
            "imageURL": "https://im.runware.ai/image/os/a14d18/ws/2/ii/77da2d99-a6d3-44d9-b8c0-ae9fb06b6200.jpg",
            "cost": 0.0013
          }
        ]
      }
    }
  ]
}
```

### Failed task

When the original task failed, the `response` object contains an `errors` array with the error details from the original failure.

```json
{
  "data": [
    {
      "taskType": "getTaskDetails",
      "taskUUID": "b880f077-e514-58ef-0ebd-ce1c37b46eb7",
      "request": [
        {
          "taskType": "imageInference",
          "model": "bfl:flux@3-image-klein",
          "positivePrompt": "a landscape",
          "width": 1024,
          "height": 1024,
          "numberResults": 1,
          "inputs": {
            "referenceImages": [
              "https://im.runware.ai/image/ws/5/bucket/media-storage/ii/4e7a91c3-28d5-4f6b-a0e2-7c3d8f1b5a94",
              "https://im.runware.ai/image/ws/5/bucket/media-storage/ii/d2f08b47-9c31-4a85-be6f-5e9a12c7d403",
              "https://im.runware.ai/image/ws/5/bucket/media-storage/ii/8b5c3e19-f7a2-4d60-91c4-a6e8d0f23b71",
              "https://im.runware.ai/image/ws/5/bucket/media-storage/ii/c1d94f6a-3b82-47e5-a5c0-9f2e71d08b36",
              "https://im.runware.ai/image/ws/5/bucket/media-storage/ii/7a0e5d93-6f14-4c28-b9d7-e3c1a84f2650"
            ]
          },
          "taskUUID": "b880f077-e514-58ef-0ebd-ce1c37b46eb7"
        }
      ],
      "response": {
        "errors": [
          {
            "code": "invalidReferenceImagesCount",
            "message": "Invalid number of elements for 'inputs.referenceImages' parameter. Reference images must contain between 1 and 4.",
            "parameter": "inputs.referenceImages",
            "type": "string[]",
            "documentation": "https://runware.ai/docs",
            "taskUUID": "b880f077-e514-58ef-0ebd-ce1c37b46eb7"
          }
        ]
      }
    }
  ]
}
```

### Task not found

If the provided `taskUUID` does not exist or belongs to a different organization, the API returns a standard error response.

```json
{
  "data": [],
  "errors": [
    {
      "code": "taskNotFound",
      "message": "No task found for the provided 'taskUUID'. The taskUUID may not exist or may belong to a different organization.",
      "parameter": "taskUUID",
      "type": "string",
      "documentation": "https://runware.ai/docs",
      "taskUUID": "abcdc144-7364-4a7c-b6e4-fadb3dbf2f67"
    }
  ]
}
```

---

### [taskType](https://runware.ai/docs/models-api/task-details#response-tasktype)

- **Type**: `string`
- **Required**: true
- **Value**: `getTaskDetails`

Identifier for the type of task this response belongs to.

### [taskUUID](https://runware.ai/docs/models-api/task-details#response-taskuuid)

- **Type**: `string`
- **Required**: true
- **Format**: `UUID v4`

UUID v4 identifier echoed from the original request, used to match async responses to their tasks.

### [request](https://runware.ai/docs/models-api/task-details#response-request)

- **Type**: `array of objects`
- **Required**: true

The original request array sent for this task. The structure of each object depends on the task type.

### [response](https://runware.ai/docs/models-api/task-details#response-response)

- **Type**: `object`
- **Required**: true

The original API response for this task. Contains a `data` array when the task completed successfully, or an `errors` array when the task failed.

---
