<?php

namespace App\Models;

use Database\Factories\InstitutionActivityFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['institution_config_revision_id', 'stable_key', 'kind', 'position', 'title', 'content', 'created_by'])]
class InstitutionActivity extends Model
{
    /** @use HasFactory<InstitutionActivityFactory> */
    use HasFactory;

    protected function casts(): array
    {
        return [
            'content' => 'array',
        ];
    }

    public function configRevision(): BelongsTo
    {
        return $this->belongsTo(InstitutionConfigRevision::class, 'institution_config_revision_id');
    }
}
