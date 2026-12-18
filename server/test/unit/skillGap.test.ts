import { describe, it, expect } from 'vitest';
import { validateSkillGap } from '../../src/skillGap.js';

const JD = 'We are hiring a QA intern who knows Playwright, TypeScript, REST APIs, Postman and SQL basics.';

describe('validateSkillGap', () => {
  it('accepts and trims valid input', () => {
    expect(validateSkillGap({ job_description: `  ${JD}  `, skills: ' Java, Selenium ' })).toEqual({
      ok: true,
      value: { job_description: JD, skills: 'Java, Selenium' },
    });
  });

  it('rejects a job description that is too short to analyse', () => {
    const r = validateSkillGap({ job_description: 'QA intern', skills: 'Java' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors).toEqual(['job_description must be at least 50 characters']);
  });

  it('rejects missing or over-long fields', () => {
    expect(validateSkillGap({}).ok).toBe(false);
    expect(validateSkillGap({ job_description: 'x'.repeat(20001), skills: 'Java' }).ok).toBe(false);
    expect(validateSkillGap({ job_description: JD, skills: 'x'.repeat(5001) }).ok).toBe(false);
  });
});
