<?php

namespace App\Enums;

enum MembershipRoleCode: string
{
    case InstitutionAdmin = 'institution_admin';
    case Instructor = 'instructor';
    case Student = 'student';
}
