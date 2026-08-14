export interface IParamDef {
  key: string
  label: string
  min: number
  max: number
  step: number
  /** 数值参数为 number；布尔参数（min=0,max=1,step=1）为 boolean，key 约定 isXxx 开头 */
  default: number | boolean
  group?: string
}

export interface ISection {
  id: string
  title: string
  chapterId: string
  content: string
  demoCode: string
  params?: IParamDef[]
  initialCamera?: {
    position: [number, number, number]
    target: [number, number, number]
  }
  difficulty: 1 | 2 | 3
  estimatedMinutes: number
}

export interface IChapter {
  id: string
  title: string
  description: string
  icon: string
  sections: ISection[]
}
