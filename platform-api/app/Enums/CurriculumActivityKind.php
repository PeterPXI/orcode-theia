<?php

namespace App\Enums;

enum CurriculumActivityKind: string
{
    case Program = 'program';
    case Module = 'module';
    case Workshop = 'workshop';
    case Lesson = 'lesson';
    case Task = 'task';
    case Project = 'project';
    case Objective = 'objective';
    case Assessment = 'assessment';
}
