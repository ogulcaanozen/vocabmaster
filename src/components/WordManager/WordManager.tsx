import { AddWordForm } from './AddWordForm';
import { WordList } from './WordList';

export function WordManager() {
  return (
    <div className="p-8 max-w-3xl mx-auto space-y-8">
      <div>
        <h2 className="text-2xl font-bold mb-1">My Vocabulary</h2>
        <p className="text-text-dim text-sm">Add new words and manage your vocabulary list.</p>
      </div>
      <AddWordForm />
      <WordList />
    </div>
  );
}
