<?php

declare(strict_types=1);

namespace Vertiice\Wflow\Tests;

use PHPUnit\Framework\TestCase;
use Vertiice\Wflow\Exception\WflowApiError;
use Vertiice\Wflow\Exception\WflowForbiddenError;
use Vertiice\Wflow\Exception\WflowNotFoundError;
use Vertiice\Wflow\Http\HttpResponse;
use Vertiice\Wflow\Wflow;

final class ClientTest extends TestCase
{
    private const KEY = 'wf_test_abcdefghijklmnop1234';
    private const BASE = 'https://api.teste';

    private function client(FakeTransport $t): Wflow
    {
        return new Wflow(self::KEY, self::BASE, 30.0, 2, $t, static function (int $ms): void {
        });
    }

    public function testSendSerializesBodyAndAuth(): void
    {
        $t = new FakeTransport([FakeTransport::json(200, ['success' => true, 'messageId' => 'wamid.1'])]);
        $res = $this->client($t)->messages->send(['to' => '5511999998888', 'text' => 'Olá'], 'pedido-9482');

        self::assertSame('wamid.1', $res['messageId']);
        self::assertSame('POST', $t->requests[0]->method);
        self::assertSame(self::BASE . '/api/v1/messages/send', $t->requests[0]->url);
        self::assertSame('Bearer ' . self::KEY, $t->header(0, 'Authorization'));
        self::assertSame('pedido-9482', $t->header(0, 'Idempotency-Key'));
        self::assertStringStartsWith('wflow-sdk-php/0.1.0', (string) $t->header(0, 'User-Agent'));
        self::assertSame(['to' => '5511999998888', 'text' => 'Olá'], json_decode((string) $t->requests[0]->body, true));
    }

    public function testToStringMasksKey(): void
    {
        $c = $this->client(new FakeTransport([]));
        self::assertStringNotContainsString(self::KEY, (string) $c);
        self::assertStringNotContainsString(self::KEY, print_r($c, true));
    }

    public function testProblemDetailsBecomeTypedError(): void
    {
        $t = new FakeTransport([FakeTransport::json(404, [
            'title' => 'Not Found', 'status' => 404, 'detail' => 'Template não encontrado.',
            'code' => 'template_not_found', 'traceId' => 'abc123',
        ])]);
        try {
            $this->client($t)->templates->get('x');
            self::fail('esperava erro');
        } catch (WflowNotFoundError $e) {
            self::assertInstanceOf(WflowApiError::class, $e);
            self::assertSame(404, $e->status);
            self::assertSame('template_not_found', $e->problemCode());
            self::assertSame('abc123', $e->traceId);
        }
    }

    public function testForbiddenMentionsScope(): void
    {
        $t = new FakeTransport([FakeTransport::json(403, ['status' => 403, 'code' => 'forbidden'])]);
        try {
            $this->client($t)->contacts->export();
            self::fail('esperava erro');
        } catch (WflowForbiddenError $e) {
            self::assertStringContainsStringIgnoringCase('escopo', $e->getMessage());
        }
    }

    public function testGetRetriesOn503(): void
    {
        $t = new FakeTransport([
            new HttpResponse(503, [], ''),
            new HttpResponse(503, [], ''),
            FakeTransport::json(200, [['id' => 'n1']]),
        ]);
        self::assertSame([['id' => 'n1']], $this->client($t)->channels->phoneNumbers());
        self::assertCount(3, $t->requests);
    }

    public function testPostWithoutIdempotencyKeyIsNotRetried(): void
    {
        $t = new FakeTransport([new HttpResponse(503, [], ''), FakeTransport::json(200, [])]);
        try {
            $this->client($t)->messages->send(['to' => '5511999998888', 'text' => 'Olá']);
            self::fail('esperava erro');
        } catch (WflowApiError $e) {
            self::assertSame(503, $e->status);
        }
        self::assertCount(1, $t->requests);
    }

    public function testPostWithIdempotencyKeyIsRetried(): void
    {
        $t = new FakeTransport([new HttpResponse(503, [], ''), FakeTransport::json(200, ['success' => true])]);
        self::assertTrue($this->client($t)->messages->send(['to' => '5511999998888', 'text' => 'Olá'], 'k1')['success']);
        self::assertCount(2, $t->requests);
    }

    public function testMediaUploadThreeSteps(): void
    {
        $data = '%PDF-1.4 conteudo';
        $t = new FakeTransport([
            FakeTransport::json(200, ['id' => 'm1', 'uploadUrl' => 'https://s3.teste/b/obj?X-Amz-Signature=1',
                'uploadHeaders' => ['Content-Type' => 'application/pdf'], 'expiresAt' => '2026-12-19T00:00:00Z']),
            new HttpResponse(200, [], ''),
            FakeTransport::json(200, ['id' => 'm1', 'publicUrl' => 'https://s3.teste/b/obj']),
        ]);
        $res = $this->client($t)->media->upload($data, 'nota.pdf', 'application/pdf');

        self::assertSame('https://s3.teste/b/obj', $res['publicUrl']);
        self::assertSame(['fileName' => 'nota.pdf', 'mimeType' => 'application/pdf', 'sizeBytes' => strlen($data)],
            json_decode((string) $t->requests[0]->body, true));
        self::assertSame('PUT', $t->requests[1]->method);
        self::assertSame('https://s3.teste/b/obj?X-Amz-Signature=1', $t->requests[1]->url);
        self::assertNull($t->header(1, 'Authorization'));
        self::assertSame((string) strlen($data), $t->header(1, 'Content-Length'));
        self::assertSame('application/pdf', $t->header(1, 'Content-Type'));
        self::assertSame($data, $t->requests[1]->body);
        self::assertSame(self::BASE . '/api/v1/media/m1/complete', $t->requests[2]->url);
    }
}
