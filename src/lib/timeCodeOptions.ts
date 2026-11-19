/*
  The fixed choices for your work timesheet, so codes are picked from a list instead of typed.
  - Time code: only Work Hours or Vacation.
  - Project: your 2026 business case (BC) codes, from the "USE THESE > 2026 BC#s" column of the
    2026 mapping sheet (each listed once), plus the two Opex admin codes.
  - Activity: the five activities you use.
  To change a list next year, edit it here.
*/

export const WORK = 'WRK - Work Hours'
export const VACATION = 'VAC - Vacation'
export const TIME_CODE_OPTIONS = [WORK, VACATION] as const

/** A vacation code is just hours: no application, project or activity. */
export const isVacation = (timeCode: string) => timeCode.trim().toUpperCase().startsWith('VAC')

export const ACTIVITY_OPTIONS = [
  'Planning, Tracking & Mgmt',
  'Requirements Definition & General Design',
  'Detail Design',
  'Administration',
  'Training Conference',
] as const

export interface ProjectGroup {
  label: string
  note?: string
  projects: string[]
}

export const PROJECT_GROUPS_2026: ProjectGroup[] = [
  {
    label: 'Experience Design - Products',
    projects: [
      'BC#8491 - VCGUX Hrdwr Dsgn Hm+Entrtn [1]',
      'BC#8483 - VCGUX Home Apps & Services [1]',
      'BC#8489 - VCGUX Hm Dvcs & Cnnctvty [1]',
      'BC#8481 - VCGUX +Protect App [1]',
      'BC#8487 - VCGUX Cloud [1]',
      'BC#8495 - VCGUX Family Devices Hrdwr [1]',
      'BC#8485 - VCGUX Family Unification [1]',
    ],
  },
  { label: 'Experience Design - Service Plans & Offers', projects: ['BC#13322 - VCGUX Service Plans&Offers [1]', 'BC#14492 - VCGUX Project Phoenix [1]'] },
  { label: 'Experience Design - Device & Accessory', projects: ['BC#13324 - VCGUX Device/Accessory [1]'] },
  { label: 'Experience Design - Base Marketing', projects: ['BC#13326 - VCGUX Base Marketing [1]'] },
  { label: 'Experience Design - CSO', projects: ['BC#13328 - VCGUX Distribution Ops [1]', 'BC#12360 - VCGUX Agnt Trnsfrm (Maslow) [1]'] },
  {
    label: 'Experience Design - CXO',
    // The sheet says CXO is waiting on its assignment, but it will be one of the first three.
    note: 'Waiting on assignment: one of the first three',
    projects: [
      'BC#13724 - VCGUX Dgtl Asstd Tchpnts [1]',
      'BC#13728 - VCGUX AI Experience Prdcts [1]',
      'BC#13730 - VCGUX Experience Products [1]',
      'BC#11138 - VCGUX Elvis [1]',
    ],
  },
  { label: 'Experience Design - CCS', projects: ['BC#13330 - VCGUX Customer Service Ops [1]'] },
  { label: 'Experience Design - VDS', projects: ['BC#8561 - VCGUX VDS-ExperienceDesign [1]'] },
  { label: 'Admin (Opex)', projects: ['BC#9949 - VCGUX General Admin [1]', 'BC#9953 - VCGUX CX Strtgy & Rqrmnts [1]'] },
]

export const ALL_PROJECTS_2026 = PROJECT_GROUPS_2026.flatMap((g) => g.projects)

/** The admin sheet says General Admin always goes with application 24971. */
export const SUGGESTED_APPLICATION: Record<string, string> = {
  'BC#9949 - VCGUX General Admin [1]': '24971',
}

/*
  What each admin code is for, from the "VCGUX General Administration Business Case Code Use Cases"
  sheet. Shown in the code form so it's easier to pick the right project + activity.
  Only these two codes have guidance so far; add more here as you get it.
*/
export interface ProjectGuide {
  /** One or two lines about when to use the project code. */
  about: string
  /** The activities the sheet lists for this code, each with what counts as that activity. */
  activities: Partial<Record<(typeof ACTIVITY_OPTIONS)[number], string[]>>
}

export const PROJECT_GUIDES: Record<string, ProjectGuide> = {
  'BC#9949 - VCGUX General Admin [1]': {
    about: 'General work that isn’t part of a project. Use application 24971 with this code.',
    activities: {
      Administration: [
        'CXO all-hands, mingles, design shares and other VCG/CXO non-design gatherings',
        'Yearly goals and accomplishments',
        'Design consultancy support, vendor meetings, India/US org-level activities',
        'Getting tech support',
        'Other general admin: email, non-project documents, etc.',
        'Volunteer time',
      ],
      'Planning, Tracking & Mgmt': [
        'Hiring and HR activities',
        'Reviewing and researching candidates',
        'Interviewing and onboarding',
        'Team and 1:1 meetings that aren’t about a project',
      ],
      'Training Conference': [
        'VZ Learning and Development training',
        'Conference or meeting travel not tied to a project',
        'Any AI-related training',
      ],
    },
  },
  'BC#9953 - VCGUX CX Strtgy & Rqrmnts [1]': {
    about:
      'Only for work on projects that don’t have their own BC code yet. Once a project gets its own code, switch to that one. Detail Design isn’t allowed with this code.',
    activities: {
      'Planning, Tracking & Mgmt': [
        'Data readouts not tied to a specific project (e.g. CMI readouts)',
        'Meetings where you listen in on projects for awareness (CXO Experience Share, Interlock, etc.)',
        'Meetings updating other teams on project timing or progress',
      ],
      'Requirements Definition & General Design': [
        'Creating, customizing and managing backlog or library components, or making workflows more efficient',
        'Exploratory or anticipatory design for proposed work that doesn’t have a billing code yet',
      ],
    },
  },
}
