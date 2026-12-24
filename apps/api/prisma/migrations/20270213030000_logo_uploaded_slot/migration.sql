-- The logo a person uploads is its own place (docs/features/brand-assets.md): the source the
-- Designer draws the brand's two logos from, never one of them and never replaced by them.
ALTER TYPE "logo_slot" ADD VALUE 'uploaded' BEFORE 'main';
