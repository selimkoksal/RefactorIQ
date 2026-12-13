import { Eraser, FilePlus2, Play } from 'lucide-react';
import type { FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { CodeSampleDto, LanguageDto } from '../../../api/types';
import { testIds } from '../../../app/testIds';
import { Button, Select, TextField } from '../../../components/ui';
import { MAX_FILE_NAME_LENGTH } from '../analyzerModel';
import { FileUploadButton } from './FileUploadButton';
import { SamplePicker } from './SamplePicker';
import styles from './Toolbar.module.css';

export interface AnalyzerToolbarProps {
  languages: ReadonlyArray<LanguageDto>;
  /** The language of the draft, or of the saved analysis on screen. */
  language: LanguageDto;
  fileName: string;
  /** True while a saved analysis is on screen: its language and file name cannot be changed. */
  locked: boolean;
  canAnalyze: boolean;
  /** Explains why "Analyze" is disabled. */
  analyzeHint?: string;
  isAnalyzing: boolean;
  /** False when there is nothing to clear (an empty draft). */
  canReset: boolean;
  onLanguageChange: (languageId: string) => void;
  onFileNameChange: (fileName: string) => void;
  /** New source text from an upload or a sample. */
  onSourceLoaded: (code: string, fileName: string) => void;
  onAnalyze: () => void;
  onReset: () => void;
}

/** Top row of the analyzer: where the code comes from, what it is called, and "Analyze". */
export function AnalyzerToolbar({
  languages,
  language,
  fileName,
  locked,
  canAnalyze,
  analyzeHint,
  isAnalyzing,
  canReset,
  onLanguageChange,
  onFileNameChange,
  onSourceLoaded,
  onAnalyze,
  onReset,
}: AnalyzerToolbarProps) {
  const { t } = useTranslation();

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (canAnalyze) {
      onAnalyze();
    }
  }

  function handleSample(sample: CodeSampleDto): void {
    onSourceLoaded(sample.content, sample.fileName);
  }

  return (
    <form
      className={styles.toolbar}
      aria-label={t('analyzer:toolbar.label')}
      onSubmit={handleSubmit}
      data-testid={testIds.analyzer.toolbar}
    >
      <Select
        label={t('labels.language')}
        value={language.id}
        options={languages.map((item) => ({ value: item.id, label: item.displayName }))}
        onChange={onLanguageChange}
        disabled={locked || isAnalyzing}
        className={styles.language}
        testId={testIds.analyzer.languageSelect}
      />
      <TextField
        label={t('analyzer:toolbar.fileName')}
        value={fileName}
        onChange={onFileNameChange}
        placeholder={t('analyzer:toolbar.fileNamePlaceholder', { extension: language.fileExtensions[0] ?? '' })}
        maxLength={MAX_FILE_NAME_LENGTH}
        autoComplete="off"
        spellCheck={false}
        disabled={locked || isAnalyzing}
        className={styles.fileName}
        testId={testIds.analyzer.fileNameInput}
      />
      <SamplePicker languageId={language.id} onPick={handleSample} />
      <FileUploadButton extensions={language.fileExtensions} disabled={isAnalyzing} onLoaded={onSourceLoaded} />

      <div className={styles.primary}>
        {locked ? (
          <Button icon={<FilePlus2 />} onClick={onReset} testId={testIds.analyzer.newButton}>
            {t('analyzer:toolbar.newAnalysis')}
          </Button>
        ) : (
          <Button
            variant="ghost"
            icon={<Eraser />}
            onClick={onReset}
            disabled={!canReset || isAnalyzing}
            testId={testIds.analyzer.clearButton}
          >
            {t('actions.clear')}
          </Button>
        )}
        <Button
          type="submit"
          variant="primary"
          icon={<Play />}
          loading={isAnalyzing}
          disabled={!canAnalyze}
          title={analyzeHint}
          testId={testIds.analyzer.analyzeButton}
        >
          {t('analyzer:toolbar.analyze')}
        </Button>
      </div>
    </form>
  );
}
