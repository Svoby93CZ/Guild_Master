import React from 'react';

/** Odkud se předmět táhne – z truhly, nebo ze slotu hrdiny. */
export type DragSource = { from: 'inventory'; itemId: string } | { from: 'hero'; itemId: string; heroId: string; slot: 'weapon' | 'armor' };

const MIME = 'application/x-guild-item';

/** Táhnutí předmětů myší mezi truhlou a hrdiny (na dotyku slouží tlačítka). */
export const startItemDrag = (e: React.DragEvent, source: DragSource) => {
  e.dataTransfer.setData(MIME, JSON.stringify(source));
  e.dataTransfer.setData('text/plain', source.itemId);
  e.dataTransfer.effectAllowed = 'move';
};

export const readItemDrag = (e: React.DragEvent): DragSource | null => {
  try {
    const raw = e.dataTransfer.getData(MIME);
    return raw ? (JSON.parse(raw) as DragSource) : null;
  } catch {
    return null;
  }
};

export const allowItemDrop = (e: React.DragEvent) => {
  if (e.dataTransfer.types.includes(MIME)) {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  }
};
